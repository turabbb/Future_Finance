import NavBar from "@/components/NavBar";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Calendar as CalendarIcon, Sparkles, TrendingUp, AlertTriangle, Target, DollarSign, PieChart, Clock, Receipt } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";

// Enhanced advice formatter component - ONLY for formatting the text content
const FormattedAdvice = ({ advice, showContent }) => {
  // Function to parse and format the advice text
  const formatAdviceContent = (text) => {
    const sections = text.split('\n\n').filter(section => section.trim());
    const formattedSections = [];

    sections.forEach((section, index) => {
      const trimmedSection = section.trim();

      // Check if section is a header (contains keywords or is short and ends with colon)
      const isHeader = /^(summary|overview|recommendations?|suggestions?|analysis|conclusion|key points?|action items?|next steps?):/i.test(trimmedSection) ||
                      (trimmedSection.length < 80 && trimmedSection.endsWith(':'));

      // Check if section contains bullet points or numbered lists
      const hasBullets = /^[-•*]\s/m.test(trimmedSection) || /^\d+\.\s/m.test(trimmedSection);

      if (isHeader) {
        formattedSections.push({
          type: 'header',
          content: trimmedSection.replace(/:$/, ''),
          index
        });
      } else if (hasBullets) {
        // Parse bullet points or numbered lists
        const items = trimmedSection.split(/\n(?=[-•*]\s|\d+\.\s)/).map(item => item.trim()).filter(Boolean);
        formattedSections.push({
          type: 'list',
          items,
          index
        });
      } else {
        // Regular paragraph
        formattedSections.push({
          type: 'paragraph',
          content: trimmedSection,
          index
        });
      }
    });

    return formattedSections;
  };

  // Function to get appropriate icon for section content
  const getSectionIcon = (content) => {
    const text = content.toLowerCase();
    if (text.includes('budget') || text.includes('expense')) return DollarSign;
    if (text.includes('investment') || text.includes('portfolio')) return TrendingUp;
    if (text.includes('goal') || text.includes('target')) return Target;
    if (text.includes('warning') || text.includes('risk') || text.includes('debt')) return AlertTriangle;
    if (text.includes('allocation') || text.includes('distribution')) return PieChart;
    if (text.includes('plan') || text.includes('timeline')) return Clock;
    return Sparkles;
  };

  const formattedSections = formatAdviceContent(advice);

  return (
    <div className="space-y-6">
      {formattedSections.map((section, index) => {
        const delay = index * 150;

        return (
          <div
            key={section.index}
            className={cn(
              "transition-all duration-700 ease-out",
              showContent
                ? "opacity-100 translate-x-0"
                : "opacity-0 translate-x-4"
            )}
            style={{ transitionDelay: `${delay}ms` }}
          >
            {section.type === 'header' && (
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-primary/10 dark:bg-primary/20 rounded-lg">
                  {(() => {
                    const Icon = getSectionIcon(section.content);
                    return <Icon className="w-5 h-5 text-primary dark:text-primary-300" />;
                  })()}
                </div>
                <h3 className="text-xl font-semibold text-foreground dark:text-gray-100">
                  {section.content}
                </h3>
              </div>
            )}

            {section.type === 'list' && (
              <div className="space-y-3">
                {section.items.map((item, itemIndex) => {
                  const cleanItem = item.replace(/^[-•*]\s|\d+\.\s/, '').trim();
                  const isNumbered = /^\d+\.\s/.test(item);

                  return (
                    <div
                      key={itemIndex}
                      className={cn(
                        "flex items-start gap-3 p-3 rounded-lg bg-muted/30 dark:bg-gray-800/50 border-l-4 transition-all duration-300 hover:bg-muted/50 dark:hover:bg-gray-700/50 hover:border-l-primary",
                        "transition-all duration-700 ease-out",
                        showContent
                          ? "opacity-100 translate-x-0"
                          : "opacity-0 translate-x-4"
                      )}
                      style={{ transitionDelay: `${delay + (itemIndex * 50)}ms` }}
                    >
                      <div className="flex-shrink-0 mt-0.5">
                        {isNumbered ? (
                          <div className="w-6 h-6 bg-primary text-primary-foreground dark:text-gray-100 rounded-full flex items-center justify-center text-sm font-semibold">
                            {item.match(/^(\d+)/)?.[1]}
                          </div>
                        ) : (
                          <div className="w-2 h-2 bg-primary rounded-full mt-2"></div>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-foreground dark:text-gray-200 flex-1">
                        {cleanItem}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {section.type === 'paragraph' && (
              <div className="prose prose-sm max-w-none">
                <p className="text-foreground dark:text-gray-200 leading-relaxed bg-card/50 dark:bg-gray-800/50 p-4 rounded-lg border border-border/50 dark:border-gray-700">
                  {section.content}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

type TrackerEntry = { amount: number; type: 'expense' | 'side-income'; category: string; description: string; date?: string };
type TrackerData = {
  monthly_income: number;
  side_income: number;
  total_income: number;
  total_expense: number;
  net_savings: number;
  entries: TrackerEntry[];
};

export default function FinancialAdvice(){
  const [month, setMonth] = useState(new Date());
  const [advice, setAdvice] = useState("");
  const [loading, setLoading] = useState(false);
  const [showContent, setShowContent] = useState(false);
  const [tracker, setTracker] = useState<TrackerData | null>(null);
  const [loadingTracker, setLoadingTracker] = useState(false);
  const navigate = useNavigate();

  useEffect(()=>{ document.title = "GreenLedger – Financial Advice"; },[]);

  // Fetch tracker data when month changes
  useEffect(() => {
    fetchTrackerData();
  }, [month]);

  // Fade-in animation when advice is received
  useEffect(() => {
    if (advice) {
      setShowContent(false);
      const timer = setTimeout(() => setShowContent(true), 100);
      return () => clearTimeout(timer);
    }
  }, [advice]);

  const fetchTrackerData = async () => {
    setLoadingTracker(true);
    try {
      const token = localStorage.getItem('gl_token');
      if (!token) {
        navigate('/auth');
        return;
      }

      const monthStr = format(month, 'yyyy-MM');
      const res = await fetch(`/api/dashboard/tracker?month=${monthStr}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.ok) {
        const data = await res.json();
        setTracker(data);
      }
    } catch (e) {
      console.error('Failed to fetch tracker data:', e);
    } finally {
      setLoadingTracker(false);
    }
  };

  const onAdvice = async () => {
    try{
      setLoading(true);
      setAdvice("");
      setShowContent(false);

      const token = localStorage.getItem('gl_token');
      if(!token){ navigate('/auth'); return; }

      const res = await fetch('/api/advisor/financial-advice', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if(!res.ok){ throw new Error(`Failed (${res.status})`); }
      const data = await res.json();
      setAdvice(data?.advice || "");
    }catch(e){
      toast({ title: 'Error', description: e?.message || String(e) });
    }finally{
      setLoading(false);
    }
  };

  const getExpenseEntries = () => {
    return tracker?.entries?.filter(entry => entry.type === 'expense') || [];
  };

  const formatCurrency = (amount: number) => {
    return `PKR ${amount.toLocaleString()}`;
  };

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="container mx-auto px-4 pt-28 pb-16 space-y-6">
        <section className="grid md:grid-cols-4 gap-4">
          <Card className="hover:shadow-lg transition-shadow duration-300 dark:bg-gray-900 dark:border-gray-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm dark:text-gray-100">Select Month</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-sm dark:bg-gray-800 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-700">
                    <CalendarIcon className="mr-2 h-4 w-4" />{format(month,'PPP')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 dark:bg-gray-800 dark:border-gray-700" align="start">
                  <Calendar mode="single" selected={month} onSelect={(d)=> d && setMonth(d)} initialFocus className={cn("p-3 pointer-events-auto dark:bg-gray-800 dark:text-gray-200")} />
                </PopoverContent>
              </Popover>
            </CardContent>
          </Card>

          <Card className="md:col-span-3 hover:shadow-lg transition-shadow duration-300 dark:bg-gray-900 dark:border-gray-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 dark:text-gray-100">
                <Receipt className="w-5 h-5 text-primary" />
                Monthly Overview - {format(month, 'MMMM yyyy')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingTracker ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                </div>
              ) : tracker ? (
                <div className="space-y-4">
                  {/* Summary Stats */}
                  <div className="grid grid-cols-3 gap-4 mb-4">
                    <div className="text-center p-3 bg-green-50 dark:bg-green-900/40 rounded-lg border border-green-200 dark:border-green-700">
                      <div className="text-sm text-green-600 dark:text-green-300 font-medium">Total Income</div>
                      <div className="text-lg font-bold text-green-700 dark:text-green-200">{formatCurrency(tracker.total_income)}</div>
                    </div>
                    <div className="text-center p-3 bg-red-50 dark:bg-red-900/40 rounded-lg border border-red-200 dark:border-red-700">
                      <div className="text-sm text-red-600 dark:text-red-300 font-medium">Total Expenses</div>
                      <div className="text-lg font-bold text-red-700 dark:text-red-200">{formatCurrency(tracker.total_expense)}</div>
                    </div>
                    <div className="text-center p-3 bg-blue-50 dark:bg-blue-900/40 rounded-lg border border-blue-200 dark:border-blue-700">
                      <div className="text-sm text-blue-600 dark:text-blue-300 font-medium">Net Savings</div>
                      <div className="text-lg font-bold text-blue-700 dark:text-blue-200">{formatCurrency(tracker.net_savings)}</div>
                    </div>
                  </div>

                  {/* Recent Expenses */}
                  <div>
                    <h4 className="font-semibold mb-3 text-foreground dark:text-gray-100">Recent Expenses</h4>
                    {getExpenseEntries().length > 0 ? (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {getExpenseEntries()
                          .sort((a, b) => new Date(b.date || '').getTime() - new Date(a.date || '').getTime())
                          .slice(0, 8)
                          .map((expense, index) => (
                            <div key={index} className="flex items-center justify-between p-2 bg-muted/30 dark:bg-gray-800/50 rounded-md hover:bg-muted/50 dark:hover:bg-gray-700/50 transition-colors">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium dark:text-gray-200">{expense.description || 'Unnamed expense'}</span>
                                  <span className="text-xs px-2 py-1 bg-primary/10 dark:bg-primary/20 text-primary dark:text-primary-300 rounded-full capitalize">
                                    {expense.category}
                                  </span>
                                </div>
                                <div className="text-xs text-muted-foreground dark:text-gray-400">
                                  {expense.date ? format(new Date(expense.date), 'MMM dd, yyyy') : 'No date'}
                                </div>
                              </div>
                              <div className="text-sm font-semibold text-red-600 dark:text-red-400">
                                -{formatCurrency(expense.amount)}
                              </div>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-muted-foreground dark:text-gray-400">
                        <Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p className="text-sm">No expenses recorded for this month</p>
                      </div>
                    )}
                  </div>

                  {getExpenseEntries().length > 8 && (
                    <div className="text-center">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate('/dashboard')}
                        className="text-xs dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        View All Expenses ({getExpenseEntries().length})
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground dark:text-gray-400">
                  <p>No data available for the selected month.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
                    onClick={() => navigate('/dashboard')}
                  >
                    Add Income & Expenses
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="flex justify-end">
          <Button
            variant="hero"
            onClick={onAdvice}
            disabled={loading}
            className="relative overflow-hidden group"
          >
            {loading && (
              <>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-disabled:animate-[shimmer_2s_infinite]" />
                <div className="absolute left-3 flex items-center">
                  <Sparkles className="w-4 h-4 animate-pulse" />
                </div>
              </>
            )}
            <span className={cn("transition-all duration-200", loading && "ml-6")}>
              {loading ? 'Analyzing...' : 'Get Advice'}
            </span>
          </Button>
        </section>

        <section>
          <Card className="relative overflow-hidden hover:shadow-lg transition-shadow duration-300 dark:bg-gray-900 dark:border-gray-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 dark:text-gray-100">
                Advice Output
                {loading && (
                  <div className="flex items-center gap-1">
                    <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
                    <div className="w-2 h-2 bg-primary rounded-full animate-pulse delay-100" />
                    <div className="w-2 h-2 bg-primary rounded-full animate-pulse delay-200" />
                  </div>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="min-h-40 relative dark:text-gray-200">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-6">
                  {/* Professional loading animation */}
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-primary/20 rounded-full"></div>
                    <div className="absolute inset-0 w-16 h-16 border-4 border-transparent border-t-primary rounded-full animate-spin"></div>
                    <div className="absolute inset-2 w-12 h-12 border-4 border-transparent border-r-primary/60 rounded-full animate-spin" style={{animationDirection: 'reverse', animationDuration: '1.5s'}}></div>
                    <div className="absolute inset-4 w-8 h-8 border-4 border-transparent border-b-primary/40 rounded-full animate-spin" style={{animationDuration: '3s'}}></div>
                  </div>

                  <div className="text-center space-y-3">
                    <div className="flex items-center gap-2 justify-center">
                      <Sparkles className="w-5 h-5 text-primary animate-pulse" />
                      <p className="text-lg font-semibold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        AI Financial Advisor
                      </p>
                      <Sparkles className="w-5 h-5 text-primary animate-pulse delay-300" />
                    </div>
                    <p className="text-sm text-muted-foreground animate-pulse">
                      Analyzing your financial patterns and market trends...
                    </p>

                    {/* Animated progress dots */}
                    <div className="flex justify-center gap-1 mt-4">
                      {[...Array(5)].map((_, i) => (
                        <div
                          key={i}
                          className="w-2 h-2 bg-primary/60 rounded-full animate-pulse"
                          style={{animationDelay: `${i * 200}ms`}}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ) : advice ? (
                <div
                  className={cn(
                    "transition-all duration-700 ease-out",
                    showContent
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 translate-y-4"
                  )}
                >
                  <div className="relative">
                    {/* Success indicator */}
                    <div className={cn(
                      "absolute -top-2 -left-2 w-3 h-3 bg-green-500 rounded-full transition-all duration-500",
                      showContent ? "scale-100 opacity-100" : "scale-0 opacity-0"
                    )} />

                    {/* Enhanced formatted content */}
                    <FormattedAdvice advice={advice} showContent={showContent} />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  <div className="text-center space-y-2">
                    <Sparkles className="w-8 h-8 mx-auto text-primary/40" />
                    <p>Click "Get Advice" to receive personalized financial recommendations</p>
                  </div>
                </div>
              )}

              {/* Animated background gradient when loading */}
              {loading && (
                <div className="absolute inset-0 bg-gradient-to-r from-primary/5 via-primary/10 to-primary/5 animate-pulse pointer-events-none" />
              )}
            </CardContent>
          </Card>
        </section>
      </main>

      <style>{`
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
