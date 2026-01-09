import NavBar from "@/components/NavBar";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Line, LineChart, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { toast } from "@/hooks/use-toast";
import { Loader2, TrendingUp, TrendingDown, Activity } from "lucide-react";

interface PredictionData {
  historical: { day: number; price: number }[];
  predicted: { day: number; price: number }[];
  ticker: string;
  slope: number;
  volatility: number;
  recent_return: number;
  rmse: number;
}

type PointType = "historical" | "predicted";
interface ChartPoint { day: number; price: number; type: PointType }

export default function Stocks() {
  const [query, setQuery] = useState("");
  const [predictionData, setPredictionData] = useState<PredictionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    document.title = "FutureFinance — Stock Predictor";
  }, []);

  const onPredict = async () => {
    if (!query.trim()) {
      toast({
        title: "Missing stock symbol",
        description: "Please enter a stock ticker symbol (e.g., AAPL, TSLA)"
      });
      return;
    }

    setLoading(true);
    setError("");
    setPredictionData(null);

    try {
      const token = localStorage.getItem("gl_token");
      if (!token) {
        toast({
          title: "Authentication required",
          description: "Please log in to use the stock predictor"
        });
        return;
      }

      const formData = new FormData();
      formData.append("ticker", query.trim().toUpperCase());

      const res = await fetch("/api/predict-stock", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });

      if (!res.ok) throw new Error(`Prediction failed (${res.status})`);
      const result = await res.json();
      if (result.error) { setError(result.error); return; }

      const historicalData =
        result.historical_data?.map((price: number, index: number) => ({
          day: index,
          price: Math.round(price * 100) / 100
        })) || [];

      const predictedData =
        result.prediction_list?.map((price: number, index: number) => ({
          day: historicalData.length + index,  // <-- prediction continues after history
          price: Math.round(price * 100) / 100
        })) || [];

      setPredictionData({
        historical: historicalData,
        predicted: predictedData,
        ticker: result.ticker || query.toUpperCase(),
        slope: result.slope || 0,
        volatility: result.volatility || 0,
        recent_return: result.recent_return || 0,
        rmse: result.rmse || 0
      });

      toast({
        title: "Prediction complete",
        description: `Generated 30-day forecast for ${query.toUpperCase()}`
      });
    } catch (e: any) {
      setError(e?.message || "Failed to generate prediction");
      toast({ title: "Prediction failed", description: e?.message || String(e) });
    } finally {
      setLoading(false);
    }
  };

  // unified data source for both lines
  const chartData: ChartPoint[] = predictionData
    ? [
        ...predictionData.historical.map(d => ({ ...d, type: "historical" as const })),
        ...predictionData.predicted.map(d => ({ ...d, type: "predicted" as const }))
      ]
    : [];

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") onPredict();
  };

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="container mx-auto px-4 pt-28 pb-16 space-y-6">
        {/* Input Section */}
        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Stock Market Predictor
            </CardTitle>
          </CardHeader>
          <CardContent className="grid md:grid-cols-[1fr_auto] gap-3">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Enter stock symbol (e.g., AAPL, TSLA, GOOGL)"
              className="text-lg"
              disabled={loading}
            />
            <Button
              variant="hero"
              onClick={onPredict}
              disabled={loading || !query.trim()}
              className="min-w-[120px]"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                "Predict"
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Error Display */}
        {error && (
          <Card className="border-destructive bg-destructive/5">
            <CardContent className="pt-6">
              <p className="text-destructive">{error}</p>
            </CardContent>
          </Card>
        )}

        {/* Results Section */}
        {predictionData && (
          <>
            {/* Statistics Cards */}
            <div className="grid md:grid-cols-4 gap-4">
              <Card className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Trend</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center gap-2">
                    {predictionData.slope > 0 ? (
                      <TrendingUp className="w-4 h-4 text-green-500" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-red-500" />
                    )}
                    <span className="text-2xl font-bold">
                      {predictionData.slope > 0 ? "+" : ""}
                      {predictionData.slope.toFixed(4)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Recent Return</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold">
                    <span className={predictionData.recent_return >= 0 ? "text-green-500" : "text-red-500"}>
                      {predictionData.recent_return >= 0 ? "+" : ""}
                      {predictionData.recent_return.toFixed(2)}%
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Volatility</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold">
                    ${predictionData.volatility.toFixed(2)}
                  </div>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Model RMSE</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold">
                    ${predictionData.rmse.toFixed(2)}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Chart */}
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>{predictionData.ticker} Price Forecast</span>
                  <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-primary rounded-full" />
                      <span>Historical</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-orange-500 rounded-full" />
                      <span>Predicted</span>
                    </div>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="day"
                      type="number"                    // numeric axis so series align by 'day'
                      domain={["dataMin", "dataMax"]}  // let Recharts derive min/max
                      tick={{ fontSize: 12 }}
                      axisLine={{ stroke: "hsl(var(--border))" }}
                    />
                    <YAxis
                      tick={{ fontSize: 12 }}
                      axisLine={{ stroke: "hsl(var(--border))" }}
                      domain={[
                        (dataMin: number) => dataMin - 5,
                        (dataMax: number) => dataMax + 5,
                      ]}
                    />
                    <Tooltip
                      formatter={(value: number, _name: string, props: any) => [
                        `$${Number(value).toFixed(2)}`,
                        props?.payload?.type === "historical" ? "Historical Price" : "Predicted Price"
                      ]}
                      labelFormatter={(label) => `Day ${label}`}
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px"
                      }}
                    />

                    {/* Historical line (mask others by returning null) */}
                    <Line
                      type="monotone"
                      dataKey={(d: any) => (d.type === "historical" ? d.price : null)}
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={(props: any) => {
                        const { cx, cy, payload } = props;
                        if (!payload || payload.type !== "historical") return null;
                        return <circle cx={cx} cy={cy} r={1} fill="hsl(var(--primary))" stroke="hsl(var(--primary))" strokeWidth={1} />;
                      }}
                      connectNulls={false}
                      name="Historical Price"
                    />

                    {/* Predicted line */}
                    <Line
                      type="monotone"
                      dataKey={(d: any) => (d.type === "predicted" ? d.price : null)}
                      stroke="#f97316"
                      strokeDasharray="5 5"
                      strokeWidth={2}
                      dot={(props: any) => {
                        const { cx, cy, payload } = props;
                        if (!payload || payload.type !== "predicted") return null;
                        return <circle cx={cx} cy={cy} r={3} fill="#f97316" stroke="#f97316" strokeWidth={1} />;
                      }}
                      connectNulls={false}
                      name="Predicted Price"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Prediction Summary */}
            <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
              <CardHeader>
                <CardTitle className="text-primary">Prediction Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-semibold mb-2">30-Day Outlook</h4>
                    <p className="text-sm text-muted-foreground">
                      Based on {predictionData.historical.length} days of historical data, the model predicts a{" "}
                      {predictionData.slope > 0 ? "positive" : "negative"} trend with $
                      {predictionData.slope.toFixed(4)} daily change slope.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">Risk Assessment</h4>
                    <p className="text-sm text-muted-foreground">
                      Recent volatility of ${predictionData.volatility.toFixed(2)} suggests{" "}
                      {predictionData.volatility > 10 ? "high" : predictionData.volatility > 5 ? "moderate" : "low"} risk.
                      Model accuracy: RMSE ${predictionData.rmse.toFixed(2)}.
                    </p>
                  </div>
                </div>

                {predictionData.predicted.length > 0 && (
                  <div className="pt-3 border-t border-primary/20">
                    <h4 className="font-semibold mb-2">Price Range (Next 30 Days)</h4>
                    <div className="flex gap-6 text-sm">
                      <div>
                        <span className="text-muted-foreground">Low: </span>
                        <span className="font-semibold">
                          ${Math.min(...predictionData.predicted.map(p => p.price)).toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">High: </span>
                        <span className="font-semibold">
                          ${Math.max(...predictionData.predicted.map(p => p.price)).toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Final: </span>
                        <span className="font-semibold">
                          ${predictionData.predicted[predictionData.predicted.length - 1]?.price.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {/* Empty State */}
        {!predictionData && !loading && !error && (
          <Card className="border-dashed border-2 border-muted-foreground/20">
            <CardContent className="pt-16 pb-16 text-center">
              <Activity className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
              <h3 className="text-lg font-semibold mb-2">Ready to Predict</h3>
              <p className="text-muted-foreground">
                Enter a stock symbol above to generate AI-powered price predictions using machine learning analysis.
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
