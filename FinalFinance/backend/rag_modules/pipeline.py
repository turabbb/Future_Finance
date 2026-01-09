import os
import re
from dotenv import load_dotenv

# LangChain Imports
from langchain.prompts import PromptTemplate
from langchain.chains import LLMChain
from langchain_community.vectorstores import Chroma
from langchain_openai import ChatOpenAI, OpenAIEmbeddings

# Load environment variables from the .env file at the project root
load_dotenv()

# Lazily initialized globals to avoid import-time failures
llm = None
db = None

# Vector DB constants
VECTOR_DB_PATH = 'backend/vectorDB'
COLLECTION_NAME = 'pakistan_products'

def ensure_resources():
    """Initialize LLM and Vector DB if needed, using environment variables.
    Raises a descriptive error if OPENAI_API_KEY is missing.
    """
    global llm, db
    if llm is not None and db is not None:
        return llm, db

    openai_api_key = os.getenv("OPENAI_API_KEY")
    if not openai_api_key:
        raise RuntimeError("OPENAI_API_KEY is not set. Add it to a .env file or environment.")

    llm = ChatOpenAI(model_name="gpt-4o", temperature=0.7, openai_api_key=openai_api_key)
    db = Chroma(
        persist_directory=VECTOR_DB_PATH,
        embedding_function=OpenAIEmbeddings(openai_api_key=openai_api_key),
        collection_name=COLLECTION_NAME,
    )
    print(f"Successfully loaded collection from {VECTOR_DB_PATH}")
    return llm, db

# --- Enhanced Search Helper ---
def get_matching_products(expense_text, db, top_k=3):
    """
    Search the vector DB for semantic and keyword matches based on the user's expense.
    Returns concatenated context string of matches.
    
    Enhanced to find more relevant matches by:
    1. Using more results (top_k=3 instead of 1)
    2. Searching for both individual words and the complete phrase
    3. Deduplicating results to avoid repetition
    """
    matches = []
    seen_docs = set()
    
    # First search the complete phrase for semantic matches
    complete_results = db.similarity_search(expense_text, k=top_k)
    for doc in complete_results:
        content = doc.page_content
        if content not in seen_docs:
            seen_docs.add(content)
            matches.append(doc)
    
    # Then search for individual keywords
    words = re.findall(r"[A-Za-z]+", expense_text.lower())
    for word in words:
        if len(word) > 3:  # Only search meaningful words (longer than 3 chars)
            res = db.similarity_search(word, k=top_k)
            for doc in res:
                content = doc.page_content
                if content not in seen_docs:
                    seen_docs.add(content)
                    matches.append(doc)
    
    return "\n".join([doc.page_content for doc in matches])

# --- Financial Advice Generator ---
def generate_financial_advice(user_expenses_summary, _llm=None, _db=None):
    """
    Generate personalized financial advice based on user expenses and matching products.
    
    Args:
        user_expenses_summary: String describing user's expense or financial question
        _llm: Optional LLM instance (will initialize if None)
        _db: Optional DB instance (will initialize if None)
        
    Returns:
        String containing financial advice in bullet point format
    """
    # Lazy init resources if not provided
    _llm, _db = ensure_resources() if _llm is None or _db is None else (_llm, _db)
    
    # Get matching products with enhanced search
    context = get_matching_products(user_expenses_summary, _db, top_k=3)

    custom_template = """
You are a professional financial advisor from Pakistan specializing in personalized money management.

Your goal is to provide specific, actionable, and helpful financial advice on any question or expense, formatted as clear bullet points.

IMPORTANT RULES:
- NEVER say "no match found" or "not in our database" or anything similar - always provide helpful advice
- ALWAYS structure your response in bullet points for readability
- DO NOT use asterisks (**) or any Markdown formatting in your responses
- Each bullet point should start with a clear heading without any special formatting or symbols
- Use provided products data when relevant, but always give advice regardless
- Focus on finding even partial or semantic matches in the product data
- Be extremely specific with numbers, percentages, and realistic Pakistani market values
- Every answer must include at least 3-5 bullet points of actionable advice

---
FEW-SHOT EXAMPLES

Example 1:
User Query: "How can I save money on my groceries? I spent 5000 PKR last week."

Response:
• Smart Shopping Strategy: Based on our market data, typical Pakistani households can reduce grocery expenses by 15-20% through careful planning. For your 5000 PKR weekly budget, aim for 4000-4250 PKR by making a shopping list and avoiding impulse purchases.

• Bulk Purchasing Advantage: Buy staples like rice, flour, and lentils in larger quantities. Our data shows Salaar Wholesalers offers 10kg bags of basmati rice at 1850 PKR versus 2400 PKR for the same amount bought in smaller packages – a 23% savings.

• Seasonal Produce Focus: Current season vegetables like spinach (saag) are available for 60 PKR/kg at Sunday bazaars versus 90 PKR/kg at supermarkets. Incorporating more seasonal items could save approximately 500 PKR weekly.

• Price Comparison Habit: Always compare prices across different stores. For example, Everyday carries Nestle Nido milk powder (900g) for 1520 PKR while some local stores charge 1650 PKR – a 130 PKR difference.

• Total Potential Savings: By implementing these strategies, you could potentially reduce your weekly grocery bill by 800-1000 PKR, resulting in annual savings of 41,600-52,000 PKR.

Example 2:
User Query: "Looking to buy a smartphone under 25000 PKR"

Response:
• Best Value Options: Our product database shows the Tecno Spark 10C (64GB) at 22,999 PKR offers excellent value with 4GB RAM and decent camera quality compared to similarly priced alternatives.

• Timing Your Purchase: Wait for online sales events like Daraz Mobile Week where prices typically drop 10-15%. Last month, the Samsung Galaxy A04s was available for 23,499 PKR (regular price 26,999 PKR).

• Consider Renewed Options: Certified renewed phones from reputable sellers like PayMore offer 20-30% savings with 6-month warranties. A renewed Xiaomi Redmi Note 11 might be available around 24,000 PKR.

• Extended Payment Plans: If purchasing from retail chains like Techno City, inquire about 0% installment plans with partner banks, which can spread the cost over 3-6 months without additional fees.

• Protection Investment: Allocate 1,000-1,500 PKR for a quality tempered glass and protective case to extend your phone's lifespan and protect resale value.

---
User's Financial Query/Expenses:
{question}

Relevant Products Information:
{context}

Now, provide your detailed financial advice in bullet points. REMEMBER: DO NOT use any asterisks (**) or markdown formatting in your response. Start each bullet point with a simple heading followed by a colon:
"""

    CUSTOM_PROMPT = PromptTemplate(
        template=custom_template,
        input_variables=["context", "question"]
    )

    chain = LLMChain(llm=_llm, prompt=CUSTOM_PROMPT)
    advice = chain.run(context=context if context else "(No direct product matches, providing general advice)", 
                      question=user_expenses_summary)

    return advice
