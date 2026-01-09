import NavBar from "@/components/NavBar";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, DollarSign, TrendingUp, AlertTriangle, Info } from "lucide-react";
import { format, addBusinessDays } from "date-fns";
import { cn } from "@/lib/utils";
import { Pie, PieChart, ResponsiveContainer, Cell, Tooltip, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend } from "recharts";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";

const COLORS = [
  'hsl(var(--primary) / 1.0)',
  'hsl(var(--primary) / 0.9)',
  'hsl(var(--primary) / 0.8)',
  'hsl(var(--primary) / 0.7)',
  'hsl(var(--primary) / 0.6)',
  'hsl(var(--primary) / 0.5)',
  'hsl(var(--primary) / 0.4)',
  'hsl(var(--primary) / 0.3)',
  'hsl(var(--primary) / 0.2)',
  'hsl(var(--primary) / 0.1)'
];

interface HoldingAllocation {
  symbol: string;
  name: string;
  weight_pct: number;
  allocated_amount: number;
}

interface SimulationSnapshot {
  date: string;
  day_index: number;
  projected_value: number;
  projected_value_upper: number;
  projected_value_lower: number;
  holdings_allocation_at_day: HoldingAllocation[];
  advice: string;
}

interface PredictionData {
  ticker: string;
  historical_dates: string[];
  historical_prices: number[];
  future_dates: string[];
  predictions: number[];
  upper_band: number[];
  lower_band: number[];
}

interface TrackerData {
  monthly_income: number;
  side_income: number;
  total_income: number;
  total_expense: number;
  net_savings: number;
  entries: any[];
}

export default function InvestmentAdvice() {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [investmentAmount, setInvestmentAmount] = useState<string>("10000");
  const [ticker, setTicker] = useState<string>("VOO");
  const [loading, setLoading] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot | null>(null);
  const [predictionData, setPredictionData] = useState<PredictionData | null>(null);
  const [error, setError] = useState<string>("");
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [userSavings, setUserSavings] = useState<number>(0);
  const [investmentAmountUSD, setInvestmentAmountUSD] = useState<number>(0); // Store USD equivalent
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "FutureFinance — Investment Advice";
    fetchUserSavings();
  }, []);

  const fetchUserSavings = async () => {
    try {
      const token = localStorage.getItem('gl_token');
      if (!token) {
        navigate('/auth');
        return;
      }

      const currentMonth = new Date().toISOString().slice(0, 7);
      const response = await fetch(`/api/dashboard/tracker?month=${currentMonth}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) {
        const data: TrackerData = await response.json();
        const savings = Math.max(0, data.net_savings);
        setUserSavings(savings);
        // Don't auto-fill the investment amount, just show savings as reference
      }
    } catch (error) {
      console.error('Failed to fetch user savings:', error);
    }
  };

  const calculateDayIndex = (targetDate: Date): number => {
    const today = new Date();
    const diffTime = targetDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.min(diffDays, 99)); // Cap at 99 since backend max is 100 days
  };

  const fetchAdviceForDay = async (dayIndex: number) => {
    if (!investmentAmount || parseFloat(investmentAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid investment amount greater than 0.",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);
    setError("");

    try {
      const pkrAmount = parseFloat(investmentAmount);
      const usdAmount = convertPKRtoUSD(pkrAmount); // Convert PKR to USD

      const response = await fetch(
        `http://localhost:8000/api/invest/simulate/day?` +
        new URLSearchParams({
          ticker,
          days: "100",
          amount: usdAmount.toString(), // Send USD amount to API
          day_index: dayIndex.toString(),
          holdings_limit: "20"
        })
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.snapshot?.error) {
        throw new Error(data.snapshot.error);
      }

      setSnapshot(data.snapshot);
      setSelectedDayIndex(dayIndex);

      // Update selected date to match the clicked day
      if (predictionData && predictionData.future_dates[dayIndex]) {
        setSelectedDate(new Date(predictionData.future_dates[dayIndex]));
      }

      toast({
        title: "Advice Updated",
        description: `Investment advice updated for day ${dayIndex + 1}`
      });

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to generate advice";
      setError(errorMessage);
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const onGetAdvice = async () => {
    if (!investmentAmount || parseFloat(investmentAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid investment amount greater than 0.",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);
    setError("");

    try {
      const pkrAmount = parseFloat(investmentAmount);
      const usdAmount = convertPKRtoUSD(pkrAmount); // Convert PKR to USD
      setInvestmentAmountUSD(usdAmount); // Store USD amount for comparisons
      const dayIndex = calculateDayIndex(selectedDate);

      // First fetch prediction data for the chart
      const predResponse = await fetch(
        `http://localhost:8000/api/predict/?ticker=${ticker}&days=100`
      );

      if (!predResponse.ok) {
        throw new Error(`Failed to fetch predictions: ${predResponse.status}`);
      }

      const predData = await predResponse.json();

      if (predData.error) {
        throw new Error(predData.error);
      }

      setPredictionData(predData);

      // Then fetch advice for the selected day
      const response = await fetch(
        `http://localhost:8000/api/invest/simulate/day?` +
        new URLSearchParams({
          ticker,
          days: "100",
          amount: usdAmount.toString(), // Send USD amount to API
          day_index: dayIndex.toString(),
          holdings_limit: "20"
        })
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.snapshot?.error) {
        throw new Error(data.snapshot.error);
      }

      setSnapshot(data.snapshot);
      setSelectedDayIndex(dayIndex);

      toast({
        title: "Advice Generated",
        description: `Investment advice generated for ${format(selectedDate, 'PPP')}`
      });

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to generate advice";
      setError(errorMessage);
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleChartClick = (data: any, index: number) => {
    if (data && typeof index === 'number' && predictionData) {
      fetchAdviceForDay(index);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(amount);
  };

  // Convert PKR to USD (1 USD = 283.5 PKR)
  const convertPKRtoUSD = (pkrAmount: number): number => {
    return pkrAmount / 283.5;
  };

  const pieChartData = snapshot?.holdings_allocation_at_day?.slice(0, 10).map(holding => ({
    name: holding.symbol,
    value: holding.allocated_amount,
    percentage: holding.weight_pct
  })) || [];

  const chartData = predictionData ? predictionData.future_dates.map((date, index) => ({
    date: format(new Date(date), 'MMM dd'),
    prediction: predictionData.predictions[index],
    upper: predictionData.upper_band[index],
    lower: predictionData.lower_band[index],
    isSelected: selectedDayIndex === index
  })) : [];

  // Custom dot component to highlight selected day
  const CustomDot = (props: any) => {
    const { cx, cy, payload } = props;
    if (payload.isSelected) {
      return (
        <circle
          cx={cx}
          cy={cy}
          r={6}
          fill="hsl(var(--primary))"
          stroke="#fff"
          strokeWidth={2}
          className="animate-pulse"
        />
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="container mx-auto px-4 pt-28 pb-16 space-y-6">
        <section className="grid md:grid-cols-3 gap-6">
          <Card className="hover:shadow-lg transition-all duration-300 dark:bg-gray-900 dark:border-gray-800 border-l-4 border-l-green-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg dark:text-gray-100 flex items-center gap-3">
                <div className="p-2 bg-green-100 dark:bg-green-900/50 rounded-lg">
                  <DollarSign className="h-5 w-5 text-green-600 dark:text-green-400" />
                </div>
                Investment Amount
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <Label htmlFor="amount" className="text-sm font-medium">Amount (PKR)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground font-semibold">PKR</span>
                <Input
                  id="amount"
                  type="number"
                  value={investmentAmount}
                  onChange={(e) => setInvestmentAmount(e.target.value)}
                  placeholder="10000"
                  min="1"
                  step="100"
                  className="pl-12 h-12 text-lg font-semibold border-2 focus:border-green-500 transition-colors"
                />
              </div>
              {userSavings > 0 && (
                <div className="mt-2 text-xs text-muted-foreground bg-green-50 dark:bg-green-900/20 p-3 rounded-lg border border-green-200 dark:border-green-800">
                  💰 Available savings: PKR {userSavings.toLocaleString()}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-all duration-300 dark:bg-gray-900 dark:border-gray-800 border-l-4 border-l-blue-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg dark:text-gray-100 flex items-center gap-3">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/50 rounded-lg">
                  <TrendingUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                Stock Symbol
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <Label htmlFor="ticker" className="text-sm font-medium">Stock/ETF Symbol</Label>
              <Input
                id="ticker"
                value={ticker}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
                placeholder="VOO"
                maxLength={10}
                className="h-12 text-lg font-semibold text-center border-2 focus:border-blue-500 transition-colors uppercase"
              />
              <div className="text-xs text-muted-foreground text-center bg-blue-50 dark:bg-blue-900/20 p-2 rounded">
                Popular: VOO, SPY, QQQ, AAPL
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-all duration-300 dark:bg-gray-900 dark:border-gray-800 border-l-4 border-l-purple-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg dark:text-gray-100 flex items-center gap-3">
                <div className="p-2 bg-purple-100 dark:bg-purple-900/50 rounded-lg">
                  <CalendarIcon className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                </div>
                Target Date
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <Label className="text-sm font-medium">Investment Target Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full h-12 justify-start text-left font-semibold border-2 hover:border-purple-500 transition-colors dark:bg-gray-800 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-700">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(selectedDate, 'PPP')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 dark:bg-gray-800 dark:border-gray-700" align="start">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(d) => d && setSelectedDate(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto dark:bg-gray-800 dark:text-gray-200")}
                    disabled={(date) => {
                      const today = new Date();
                      const maxDate = addBusinessDays(today, 99);
                      return date < today || date > maxDate;
                    }}
                  />
                </PopoverContent>
              </Popover>
              <div className="text-xs text-muted-foreground bg-purple-50 dark:bg-purple-900/20 p-2 rounded">
                📅 Max 99 days from today
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="flex justify-end">
          <Button
            variant="hero"
            onClick={onGetAdvice}
            disabled={loading}
            className="relative overflow-hidden group"
          >
            {loading && (
              <>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-disabled:animate-[shimmer_2s_infinite]" />
                <div className="absolute left-3 flex items-center">
                  <TrendingUp className="w-4 h-4 animate-pulse" />
                </div>
              </>
            )}
            <span className={cn("transition-all duration-200", loading && "ml-6")}>
              {loading ? 'Analyzing...' : 'Get Investment Advice'}
            </span>
          </Button>
        </section>

        {error && (
          <Card className="border-destructive">
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-4 w-4" />
                <span>{error}</span>
              </div>
            </CardContent>
          </Card>
        )}

        {snapshot && (
          <>
            {/* Key Metrics */}
            <section className="grid md:grid-cols-3 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    Projected Value
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatCurrency(snapshot.projected_value)}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Range: {formatCurrency(snapshot.projected_value_lower)} - {formatCurrency(snapshot.projected_value_upper)}
                  </div>
                  <div className={`text-sm mt-2 ${
                    snapshot.projected_value > investmentAmountUSD 
                      ? 'text-green-600' 
                      : 'text-red-600'
                  }`}>
                    {snapshot.projected_value > investmentAmountUSD ? '+' : ''}
                    {formatCurrency(snapshot.projected_value - investmentAmountUSD)}
                    ({((snapshot.projected_value / investmentAmountUSD - 1) * 100).toFixed(2)}%)
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Investment Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Ticker:</span>
                      <span className="font-medium">{ticker}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Target Date:</span>
                      <span className="font-medium">{format(new Date(snapshot.date), 'MMM dd, yyyy')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Days Ahead:</span>
                      <span className="font-medium">{snapshot.day_index + 1}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Holdings Count</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {snapshot.holdings_allocation_at_day?.length || 0}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Individual securities
                  </div>
                </CardContent>
              </Card>
            </section>

            {/* Price Projection Chart - Full Width with Click Functionality */}
            {predictionData && (
              <Card>
                <CardHeader>
                  <CardTitle>100-Day Price Projection</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    💡 Click on any point on the graph to get AI advice for that specific day
                  </p>
                </CardHeader>
                <CardContent className="h-96">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chartData}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                      onClick={(data) => {
                        if (data && data.activeLabel) {
                          const index = chartData.findIndex(item => item.date === data.activeLabel);
                          if (index >= 0) {
                            handleChartClick(data, index);
                          }
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 12 }}
                        angle={-45}
                        textAnchor="end"
                        height={60}
                      />
                      <YAxis
                        tickFormatter={(value) => `$${value.toFixed(0)}`}
                        tick={{ fontSize: 12 }}
                        domain={['dataMin - 5', 'dataMax + 5']}
                      />
                      <Tooltip
                        formatter={(value: number, name: string) => [formatCurrency(value), name]}
                        labelStyle={{ color: 'hsl(var(--foreground))' }}
                        contentStyle={{
                          backgroundColor: 'hsl(var(--background))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '6px'
                        }}
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const dayIndex = chartData.findIndex(item => item.date === label);
                            return (
                              <div className="bg-background border border-border rounded-md p-3 shadow-lg">
                                <p className="font-medium">{label}</p>
                                <p className="text-sm text-muted-foreground">Day {dayIndex + 1}</p>
                                {payload.map((entry, index) => (
                                  <p key={index} style={{ color: entry.color }}>
                                    {entry.name}: {formatCurrency(entry.value as number)}
                                  </p>
                                ))}
                                <p className="text-xs text-muted-foreground mt-2">
                                  💡 Click to get AI advice for this day
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="upper"
                        stroke="#10b981"
                        strokeDasharray="5 5"
                        name="Upper Band"
                        dot={false}
                        strokeWidth={1.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="prediction"
                        stroke="hsl(var(--primary))"
                        strokeWidth={3}
                        name="Prediction"
                        dot={<CustomDot />}
                        activeDot={{
                          r: 8,
                          fill: "hsl(var(--primary))",
                          stroke: "#fff",
                          strokeWidth: 2,
                          cursor: "pointer"
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="lower"
                        stroke="#ef4444"
                        strokeDasharray="5 5"
                        name="Lower Band"
                        dot={false}
                        strokeWidth={1.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {/* Portfolio Allocation Chart */}
            <Card>
              <CardHeader>
                <CardTitle>Portfolio Allocation</CardTitle>
              </CardHeader>
              <CardContent className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Tooltip
                      formatter={(value: number, name: string, props: any) => [
                        formatCurrency(value),
                        `${name} (${props.payload.percentage.toFixed(2)}%)`
                      ]}
                    />
                    <Pie
                      data={pieChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label={({ name, percentage }) => `${name} ${percentage.toFixed(1)}%`}
                    >
                      {pieChartData.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* AI Advice */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Info className="h-4 w-4" />
                  AI Investment Advice
                  {selectedDayIndex !== null && (
                    <span className="text-sm font-normal text-muted-foreground ml-2">
                      (Day {selectedDayIndex + 1})
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="prose prose-sm max-w-none">
                  <p className="whitespace-pre-wrap">{snapshot.advice}</p>
                </div>
              </CardContent>
            </Card>

            {/* Top Holdings Table */}
            {snapshot.holdings_allocation_at_day && snapshot.holdings_allocation_at_day.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Top Holdings Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-2">Symbol</th>
                          <th className="text-left py-2">Company Name</th>
                          <th className="text-right py-2">Weight %</th>
                          <th className="text-right py-2">Allocated Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {snapshot.holdings_allocation_at_day.slice(0, 10).map((holding, index) => (
                          <tr key={index} className="border-b">
                            <td className="py-2 font-medium">{holding.symbol}</td>
                            <td className="py-2 text-sm text-muted-foreground truncate max-w-48">
                              {holding.name}
                            </td>
                            <td className="py-2 text-right">{holding.weight_pct.toFixed(2)}%</td>
                            <td className="py-2 text-right font-medium">
                              {formatCurrency(holding.allocated_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}