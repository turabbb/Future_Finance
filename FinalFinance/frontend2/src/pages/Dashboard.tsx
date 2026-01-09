import { useEffect, useMemo, useState } from "react";
import NavBar from "@/components/NavBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis, ResponsiveContainer, Cell } from "recharts";
import { useNavigate } from "react-router-dom";

type TrackerEntry = { amount: number; type: 'expense' | 'side-income'; category: string; description: string; date?: string };
type TrackerData = {
  monthly_income: number;
  side_income: number;
  total_income: number;
  total_expense: number;
  net_savings: number;
  entries: TrackerEntry[];
};
type CategoryTotal = { category: string; total: number };
const CATS = ["Food","Transport","Utilities","Healthcare","Entertainment","Other"] as const;

export default function Dashboard(){
  const [month, setMonth] = useState<string>(new Date().toISOString().slice(0,7));
  const [incomeType, setIncomeType] = useState<'base'|'side'>('base');
  const [incomeAmount, setIncomeAmount] = useState<number>(0);
  const [expenseAmount, setExpenseAmount] = useState<number>(0);
  const [expenseCategory, setExpenseCategory] = useState<typeof CATS[number]>("Food");
  const [expenseDate, setExpenseDate] = useState<Date | undefined>(new Date());
  const [expenseDesc, setExpenseDesc] = useState<string>("");
  const [tracker, setTracker] = useState<TrackerData | null>(null);
  const [categoryTotals, setCategoryTotals] = useState<CategoryTotal[]>([]);
  const navigate = useNavigate();

  useEffect(()=>{ document.title = "GreenLedger – Dashboard"; },[]);

  async function refetch(){
    const token = localStorage.getItem('gl_token');
    if(!token){ navigate('/auth'); return; }
    const [tRes, cRes] = await Promise.all([
      fetch(`/api/dashboard/tracker?month=${month}`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`/api/dashboard/category-totals?month=${month}`, { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    if(tRes.ok) setTracker(await tRes.json());
    if(cRes.ok) setCategoryTotals(await cRes.json());
  }

  useEffect(()=>{ refetch(); },[month]);

  const saveIncome = async () => {
    if(!incomeAmount) return;
    const token = localStorage.getItem('gl_token');
    if(!token){ navigate('/auth'); return; }
    const res = await fetch('/api/dashboard/tracker/income', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amount: incomeAmount, month }),
    });
    if(res.ok) {
      refetch();
      // Clear the form
      setIncomeAmount(0);
    }
  };

  const saveExpense = async () => {
    if(!expenseAmount || !expenseDate) return;
    const token = localStorage.getItem('gl_token');
    if(!token){ navigate('/auth'); return; }
    const payload: TrackerEntry = {
      amount: expenseAmount,
      type: 'expense',
      category: expenseCategory,
      description: expenseDesc,
      date: expenseDate.toISOString().slice(0,10),
    };
    const res = await fetch('/api/dashboard/tracker/entry', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if(res.ok) {
      refetch();
      // Clear the form
      setExpenseAmount(0);
      setExpenseDesc("");
      // Reset category to default (Food) and date to today
      setExpenseCategory("Food");
      setExpenseDate(new Date());
    }
  };

  // Charts data
  const days: { day: string; expense: number }[] = (()=>{
    const map = new Map<string, number>();
    (tracker?.entries||[]).forEach(e=>{ if(e.type==='expense' && e.date){ map.set(e.date, (map.get(e.date)||0)+Number(e.amount||0)); } });
    return Array.from(map.entries()).sort((a,b)=>a[0]<b[0]? -1: 1).map(([date,total])=>({ day: date.slice(-2), expense: total }));
  })();

  const byCat = (categoryTotals||[]).map(t=>({ name: t.category, value: t.total }));
  const COLORS = ["#10b981","#059669","#34d399","#16a34a","#22c55e","#4ade80"];

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="container mx-auto px-4 pb-16">
        <div className="flex flex-col lg:flex-row gap-6 pt-28">
            <div className="lg:w-[400px] flex-shrink-0">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-green-600">Monthly Income</CardTitle>
                  </CardHeader>
                  <CardContent className="grid md:grid-cols-1 gap-4">
                    <div>
                      <Label className="mb-2 block">Month</Label>
                      <Input 
                        type="month" 
                        value={month} 
                        onChange={(e)=> setMonth(e.target.value)} 
                        className="w-48 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block">Type</Label>
                      <Select value={incomeType} onValueChange={(v)=> setIncomeType(v as 'base'|'side')}>
                        <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="base">Monthly income</SelectItem>
                          <SelectItem value="side">Side income</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-1">
                      <Label className="mb-2 block">Amount (PKR)</Label>
                      <Input type="number" min={0} value={incomeAmount} onChange={(e)=> setIncomeAmount(Number(e.target.value))} placeholder="e.g. 150000" />
                    </div>
                    <div className="md:col-span-1 flex justify-end">
                      <Button variant="hero" onClick={saveIncome} disabled={!incomeAmount}>Save Income</Button>
                    </div>
                  </CardContent>
                </Card>
            </div>
            <div className="flex-1 space-y-6">
                {/* Overview */}
                <section className="grid md:grid-cols-3 gap-4">
                  <Card className="shadow-sm">
                    <CardHeader><CardTitle className="text-green-600">Month</CardTitle></CardHeader>
                    <CardContent className="text-2xl font-semibold">{new Date(month+"-01").toLocaleDateString(undefined,{ month: 'long', year: 'numeric' })}</CardContent>
                  </Card>
                  <Card className="shadow-sm">
                    <CardHeader><CardTitle className="text-green-600">Total Income</CardTitle></CardHeader>
                    <CardContent className="text-2xl font-semibold">PKR {(tracker?.total_income||0).toLocaleString()}</CardContent>
                  </Card>
                  <Card className="shadow-sm">
                    <CardHeader><CardTitle className="text-green-600">Savings</CardTitle></CardHeader>
                    <CardContent className="text-2xl font-semibold">PKR {(tracker?.net_savings||0).toLocaleString()}</CardContent>
                  </Card>
                </section>

                {/* Expenses entry */}
                <Card>
                  <CardHeader><CardTitle className="text-green-600">Add Expense</CardTitle></CardHeader>
                  <CardContent className="grid md:grid-cols-5 gap-4">
                    <div>
                      <Label className="mb-2 block">Amount (PKR)</Label>
                      <Input type="number" min={0} value={expenseAmount} onChange={(e)=> setExpenseAmount(Number(e.target.value))} />
                    </div>
                    <div>
                      <Label className="mb-2 block">Category</Label>
                      <Select value={expenseCategory} onValueChange={(v)=> setExpenseCategory(v as any)}>
                        <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                        <SelectContent>
                          {CATS.map(c=> <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-0">
                      <Label className="mb-2 block">Date</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" className="w-full justify-start text-left overflow-hidden">
                            <CalendarIcon className="mr-2 h-4 w-4 flex-shrink-0" />
                            <span className="truncate">{expenseDate ? format(expenseDate,'MMM dd, yyyy') : 'Pick a date'}</span>
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar mode="single" selected={expenseDate} onSelect={(d)=> d && setExpenseDate(d)} initialFocus className={cn("p-3 pointer-events-auto")} />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="md:col-span-2">
                      <Label className="mb-2 block">Description</Label>
                      <Input value={expenseDesc} onChange={(e)=> setExpenseDesc(e.target.value)} placeholder="e.g. Grocery shopping" />
                    </div>
                    <div className="md:col-span-5 flex justify-end">
                      <Button variant="secondary" onClick={saveExpense} disabled={!expenseAmount || !expenseDate}>Save Expense</Button>
                    </div>
                  </CardContent>
                </Card>
            </div>
        </div>

        {/* Charts - ENHANCED SECTION */}
        <section className="grid lg:grid-cols-3 gap-6 mt-6">
          {/* Enhanced Income vs Expense Chart */}
          <Card className="lg:col-span-1 overflow-hidden">
            <CardContent className="p-0">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-card-foreground mb-1">
                    Income vs Expense
                  </h3>
                  <p className="text-sm text-muted-foreground">Current month overview</p>
                </div>

                {/* Enhanced Chart Container */}
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[{
                        name: 'This Month',
                        income: tracker?.total_income || 0,
                        expense: tracker?.total_expense || 0
                      }]}
                      margin={{
                        top: 20,
                        right: 30,
                        left: 20,
                        bottom: 20,
                      }}
                      barCategoryGap="30%"
                    >
                      {/* Enhanced grid */}
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="hsl(var(--muted))"
                        vertical={false}
                        opacity={0.3}
                      />

                      {/* X-axis styling */}
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        tick={{
                          fontSize: 12,
                          fontWeight: 500,
                          fill: 'hsl(var(--muted-foreground))'
                        }}
                        dy={10}
                      />

                      {/* Y-axis styling */}
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{
                          fontSize: 11,
                          fill: 'hsl(var(--muted-foreground))',
                          opacity: 0.7
                        }}
                        tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                      />

                      {/* Enhanced tooltip */}
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-card p-4 rounded-lg shadow-lg border border-border">
                                <p className="font-semibold text-card-foreground mb-2">{label}</p>
                                {payload.map((entry, index) => (
                                  <div key={index} className="flex items-center justify-between gap-4 mb-1">
                                    <div className="flex items-center gap-2">
                                      <div
                                        className="w-3 h-3 rounded-sm"
                                        style={{ backgroundColor: entry.color }}
                                      />
                                      <span className="text-sm text-muted-foreground capitalize">{entry.dataKey}</span>
                                    </div>
                                    <span className="text-sm font-medium text-card-foreground">
                                      PKR {entry.value?.toLocaleString()}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            );
                          }
                          return null;
                        }}
                        cursor={{
                          fill: 'hsl(var(--muted))',
                          fillOpacity: 0.1,
                          radius: 4
                        }}
                      />

                      {/* Income bar with enhanced styling */}
                      <Bar
                        dataKey="income"
                        name="Income"
                        radius={[8, 8, 0, 0]}
                        fill="hsl(var(--primary))"
                        fillOpacity={0.8}
                        stroke="hsl(var(--primary))"
                        strokeWidth={0}
                        isAnimationActive={true}
                        animationDuration={1500}
                        animationEasing="ease-in-out"
                      />

                      {/* Expense bar with enhanced styling */}
                      <Bar
                        dataKey="expense"
                        name="Expense"
                        radius={[8, 8, 0, 0]}
                        fill="hsl(var(--destructive))"
                        fillOpacity={0.8}
                        stroke="hsl(var(--destructive))"
                        strokeWidth={0}
                        isAnimationActive={true}
                        animationDuration={1500}
                        animationEasing="ease-in-out"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Enhanced bottom stats */}
                <div className="grid grid-cols-2 gap-4 mt-6 pt-6 border-t border-border">
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <div className="w-3 h-3 bg-primary rounded-sm"></div>
                      <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Total Income
                      </span>
                    </div>
                    <p className="text-xl font-bold text-card-foreground">
                      PKR {(tracker?.total_income || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <div className="w-3 h-3 bg-destructive rounded-sm"></div>
                      <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Total Expense
                      </span>
                    </div>
                    <p className="text-xl font-bold text-card-foreground">
                      PKR {(tracker?.total_expense || 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Enhanced savings indicator */}
                <div className="mt-4 p-4 bg-primary/5 rounded-lg border border-primary/20">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-primary rounded-full animate-pulse"></div>
                      <span className="text-sm font-medium text-primary">Net Savings</span>
                    </div>
                    <span className="text-lg font-bold text-primary">
                      PKR {(tracker?.net_savings || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-primary/70">
                    {tracker?.total_income ?
                      ((tracker?.net_savings || 0) / tracker.total_income * 100).toFixed(1) : 0
                    }% of total income
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Enhanced Expense by Category Chart */}
          <Card className="lg:col-span-1 overflow-hidden">
            <CardContent className="p-0">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-card-foreground mb-1">
                    Expense by Category
                  </h3>
                  <p className="text-sm text-muted-foreground">Spending breakdown</p>
                </div>

                <div className="h-64 w-full mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0];
                            return (
                              <div className="bg-card p-3 rounded-lg shadow-lg border border-border">
                                <p className="font-medium text-card-foreground">{data.name}</p>
                                <p className="text-sm text-muted-foreground">
                                  PKR {data.value?.toLocaleString()}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Pie
                        data={byCat}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        strokeWidth={2}
                        stroke="hsl(var(--background))"
                        isAnimationActive={true}
                        animationDuration={1500}
                        animationEasing="ease-in-out"
                      >
                        {byCat.map((entry, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill={COLORS[idx % COLORS.length]}
                            className="hover:opacity-80 transition-opacity"
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Category breakdown list */}
                <div className="space-y-3 pt-6 border-t border-border">
                  <div className="flex items-center justify-between text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">
                    <span>Category</span>
                    <span>Amount</span>
                  </div>
                  {byCat.length > 0 ? (
                    byCat.map((category, idx) => (
                      <div key={category.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-sm"
                            style={{ backgroundColor: COLORS[idx % COLORS.length]}}
                          />
                          <span className="text-sm font-medium text-card-foreground">
                            {category.name}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-card-foreground">
                          PKR {category.value.toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-4">
                      <p className="text-sm text-muted-foreground">No expenses yet</p>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Enhanced Expense by Day Chart */}
          <Card className="lg:col-span-1 overflow-hidden">
            <CardContent className="p-0">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-card-foreground mb-1">
                    Daily Expenses
                  </h3>
                  <p className="text-sm text-muted-foreground">Spending pattern this month</p>
                </div>

                <div className="h-64 w-full mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={days} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="hsl(var(--muted))"
                        opacity={0.3}
                      />
                      <XAxis
                        dataKey="day"
                        axisLine={false}
                        tickLine={false}
                        tick={{
                          fontSize: 11,
                          fill: 'hsl(var(--muted-foreground))'
                        }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{
                          fontSize: 11,
                          fill: 'hsl(var(--muted-foreground))'
                        }}
                        tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-card p-3 rounded-lg shadow-lg border border-border">
                                <p className="font-medium text-card-foreground">Day {label}</p>
                                <p className="text-sm text-muted-foreground">
                                  PKR {payload[0].value?.toLocaleString()}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="expense"
                        stroke="hsl(var(--primary))"
                        strokeWidth={3}
                        dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2, r: 4 }}
                        activeDot={{ r: 6, stroke: 'hsl(var(--primary))', strokeWidth: 2 }}
                        isAnimationActive={true}
                        animationDuration={1500}
                        animationEasing="ease-in-out"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Daily spending insights */}
                <div className="space-y-3 pt-6 border-t border-border">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-2 mb-1">
                        <div className="w-2 h-2 bg-primary rounded-full"></div>
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          Peak Day
                        </span>
                      </div>
                      <p className="text-sm font-bold text-card-foreground">
                        {days.length > 0 ?
                          `Day ${days.reduce((max, day) => day.expense > max.expense ? day : max, days[0])?.day || '-'}`
                          : '-'
                        }
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {days.length > 0 ?
                          `PKR ${days.reduce((max, day) => day.expense > max.expense ? day : max, days[0])?.expense.toLocaleString() || '0'}`
                          : 'No data'
                        }
                      </p>
                    </div>
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-2 mb-1">
                        <div className="w-2 h-2 bg-primary/60 rounded-full"></div>
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          Daily Avg
                        </span>
                      </div>
                      <p className="text-sm font-bold text-card-foreground">
                        PKR {days.length > 0 ?
                          Math.round(days.reduce((sum, day) => sum + day.expense, 0) / days.length).toLocaleString()
                          : '0'
                        }
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {days.length} {days.length === 1 ? 'day' : 'days'} with expenses
                      </p>
                    </div>
                  </div>

                  {/* Spending trend indicator */}
                  <div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-primary rounded-full"></div>
                        <span className="text-sm font-medium text-primary">Spending Trend</span>
                      </div>
                      <span className="text-sm font-bold text-primary">
                        {(() => {
                          if (days.length < 2) return 'Not enough data';
                          const firstHalf = days.slice(0, Math.floor(days.length / 2));
                          const secondHalf = days.slice(Math.floor(days.length / 2));
                          const firstAvg = firstHalf.reduce((sum, day) => sum + day.expense, 0) / firstHalf.length;
                          const secondAvg = secondHalf.reduce((sum, day) => sum + day.expense, 0) / secondHalf.length;
                          return secondAvg > firstAvg ? '📈 Increasing' : '📉 Decreasing';
                        })()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Entries */}
        <Card className="mt-6">
          <CardHeader><CardTitle>All Entries</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <Tabs defaultValue="expenses">
              <TabsList>
                <TabsTrigger value="expenses">Expenses</TabsTrigger>
                <TabsTrigger value="incomes">Incomes</TabsTrigger>
              </TabsList>
              <TabsContent value="expenses">
                 <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Date</th>
                      <th>Description</th>
                      <th>Category</th>
                      <th className="text-right">Amount (PKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tracker?.entries||[]).filter(e=> e.type==='expense').map((e, idx)=> (
                      <tr key={idx} className="border-t">
                        <td className="py-2">{e.date}</td>
                        <td>{e.description}</td>
                        <td className="capitalize">{e.category}</td>
                        <td className="text-right">{Number(e.amount).toLocaleString()}</td>
                      </tr>
                    ))}
                    {((tracker?.entries||[]).filter(e=> e.type==='expense').length===0) && (
                      <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">No expenses yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </TabsContent>
              <TabsContent value="incomes">
                 <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Date</th>
                      <th>Type</th>
                      <th className="text-right">Amount (PKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {([
                      { date: month+"-01", type: 'base', amount: tracker?.monthly_income||0 },
                      { date: month+"-01", type: 'side', amount: tracker?.side_income||0 },
                    ]).filter(i=> i.amount>0).map((i, idx)=> (
                      <tr key={idx} className="border-t">
                        <td className="py-2">{i.date}</td>
                        <td className="capitalize">{i.type}</td>
                        <td className="text-right">{Number(i.amount).toLocaleString()}</td>
                      </tr>
                    ))}
                    {((tracker?.monthly_income||0)+(tracker?.side_income||0)===0) && (
                      <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">No incomes yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}