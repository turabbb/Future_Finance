import NavBar from "@/components/NavBar";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { ExternalLink, RefreshCw, Calendar, Globe, TrendingUp, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface NewsArticle {
  id: string;
  title: string;
  description: string;
  source: string;
  url: string;
  publishedAt: string;
  urlToImage?: string;
}

interface NewsResponse {
  success: boolean;
  articles: NewsArticle[];
  total: number;
  last_updated: string;
  error?: string;
}

export default function Newsletter() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "FutureFinance – Financial News";
    loadNews();
  }, []);

  const loadNews = async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem('gl_token');
      if (!token) {
        navigate('/auth');
        return;
      }

      const response = await fetch('/api/news/financial', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch news (${response.status})`);
      }

      const data: NewsResponse = await response.json();

      if (data.articles && data.articles.length > 0) {
        setArticles(data.articles);
        setLastUpdated(data.last_updated);

        if (!data.success && data.error) {
          setError(`Using cached data: ${data.error}`);
        }
      } else {
        throw new Error("No articles received");
      }

    } catch (e: any) {
      setError(e?.message || "Failed to load news");
      toast({
        title: "News Load Failed",
        description: "Using sample data. Check your internet connection.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffHours / 24);

      if (diffHours < 1) return "Just now";
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString();
    } catch {
      return "Recently";
    }
  };

  const getSourceColor = (source: string) => {
    const colors = {
      'Reuters': 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
      'Bloomberg': 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
      'CNBC': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
      'Yahoo Finance': 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300',
      'MarketWatch': 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
      'Financial Times': 'bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-300'
    };
    return colors[source as keyof typeof colors] || 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
  };

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="container mx-auto px-4 pt-28 pb-16 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary-glow bg-clip-text text-transparent">
              Financial News
            </h1>
            <p className="text-muted-foreground mt-1">
              Stay updated with the latest market developments and financial insights
            </p>
          </div>

          <div className="flex items-center gap-3">
            {lastUpdated && (
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <Calendar className="w-4 h-4" />
                <span>Updated {formatDate(lastUpdated)}</span>
              </div>
            )}

            <Button
              variant="outline"
              onClick={loadNews}
              disabled={loading}
              className="hover:bg-primary/10"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span className="ml-2">Refresh</span>
            </Button>
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <Card className="border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950">
            <CardContent className="pt-4">
              <div className="flex items-center gap-2 text-yellow-800 dark:text-yellow-200">
                <Globe className="w-4 h-4" />
                <p className="text-sm">{error}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Loading State */}
        {loading && articles.length === 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader>
                  <div className="h-4 bg-muted rounded w-3/4 mb-2" />
                  <div className="h-3 bg-muted rounded w-1/2" />
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="h-3 bg-muted rounded w-full" />
                    <div className="h-3 bg-muted rounded w-5/6" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* News Articles */}
        {!loading && articles.length > 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {articles.map((article, index) => (
              <Card
                key={article.id}
                className={cn(
                  "group hover:shadow-lg transition-all duration-300 cursor-pointer border-border/50 hover:border-primary/20",
                  "hover:scale-[1.02] hover:-translate-y-1"
                )}
                onClick={() => article.url && article.url !== "#" && window.open(article.url, '_blank')}
              >
                {/* Article Image */}
                {article.urlToImage && (
                  <div className="relative overflow-hidden rounded-t-lg">
                    <img
                      src={article.urlToImage}
                      alt={article.title}
                      className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
                  </div>
                )}

                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <Badge
                      variant="secondary"
                      className={cn("text-xs font-medium", getSourceColor(article.source))}
                    >
                      {article.source}
                    </Badge>
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatDate(article.publishedAt)}
                    </div>
                  </div>

                  <CardTitle className="text-base leading-tight group-hover:text-primary transition-colors line-clamp-3">
                    {article.title}
                  </CardTitle>
                </CardHeader>

                <CardContent className="pt-0">
                  <p className="text-sm text-muted-foreground line-clamp-3 mb-3">
                    {article.description}
                  </p>

                  {article.url && article.url !== "#" && (
                    <div className="flex items-center gap-1 text-primary text-xs font-medium group-hover:gap-2 transition-all">
                      <span>Read more</span>
                      <ExternalLink className="w-3 h-3" />
                    </div>
                  )}
                </CardContent>

                {/* Hover Effect Overlay */}
                <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-lg pointer-events-none" />
              </Card>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && articles.length === 0 && (
          <Card className="text-center py-12">
            <CardContent>
              <TrendingUp className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
              <h3 className="text-lg font-semibold mb-2">No News Available</h3>
              <p className="text-muted-foreground mb-4">
                Unable to load financial news at the moment. Please try again later.
              </p>
              <Button onClick={loadNews} variant="outline">
                <RefreshCw className="w-4 h-4 mr-2" />
                Try Again
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Stats Footer */}
        {articles.length > 0 && (
          <Card className="bg-gradient-to-r from-primary/5 to-primary-glow/5 border-primary/10">
            <CardContent className="pt-6">
              <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1">
                    <Globe className="w-4 h-4 text-primary" />
                    <span className="font-medium">{articles.length}</span>
                    <span className="text-muted-foreground">articles loaded</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <TrendingUp className="w-4 h-4 text-primary" />
                    <span className="text-muted-foreground">Live financial updates</span>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground">
                  Data sourced from multiple financial news providers
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}