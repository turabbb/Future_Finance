"""
Configuration Management Module

Centralizes all application configuration and environment variable handling.
Provides type-safe configuration access with validation.
"""

import os
from typing import List, Optional
from dotenv import load_dotenv
from pydantic import BaseSettings, validator

# Load environment variables
load_dotenv()

class Settings(BaseSettings):
    """Application settings with validation"""
    
    # Database
    mongo_details: str
    
    # External APIs
    openai_api_key: str
    news_api_key: str
    google_client_id: str
    
    # Application
    environment: str = "development"
    jwt_secret_key: str = "fallback-secret-key-change-in-production"
    api_base_url: str = "http://localhost:8000"
    
    # Security
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    
    # Logging
    log_level: str = "INFO"
    
    @validator('cors_origins')
    def parse_cors_origins(cls, v: str) -> List[str]:
        """Parse CORS origins from comma-separated string"""
        return [origin.strip() for origin in v.split(',')]
    
    @validator('environment')
    def validate_environment(cls, v: str) -> str:
        """Validate environment setting"""
        valid_envs = ['development', 'staging', 'production']
        if v not in valid_envs:
            raise ValueError(f'Environment must be one of: {valid_envs}')
        return v
    
    class Config:
        env_file = ".env"
        case_sensitive = False

# Global settings instance
settings = Settings()

def get_settings() -> Settings:
    """Get application settings"""
    return settings
