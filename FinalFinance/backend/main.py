from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.routers import auth, dashboard, advisor_rag, prediction_router
from backend.app.routers import holdings_router, simulation_router
from backend.app.routers import stock_predictor, news
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "http://127.0.0.1:8080",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/user")
app.include_router(dashboard.router, prefix="/api/dashboard")
app.include_router(advisor_rag.router, prefix="/api/advisor")
app.include_router(prediction_router.router, prefix="/api/predict")
app.include_router(holdings_router.router, prefix="/api/portfolio")
app.include_router(simulation_router.router, prefix="/api/invest")
app.include_router(stock_predictor.router)
app.include_router(news.router)


@app.get("/")
def read_root():
    return {"message": "Welcome to the FinanceApp API"}
