import logging
import os

from dotenv import load_dotenv
from pydantic_settings import BaseSettings

load_dotenv()


class Settings(BaseSettings):
    environment: str | None = os.environ.get("ENVIRONMENT", "local")
    database_uri: str | None = os.environ.get("DATABASE_URI")
    redis_url: str | None = os.environ.get("REDIS_URL", "redis://localhost:6379")

    openai_api_key: str | None = os.environ.get("OPENAI_API_KEY")
    anthropic_api_key: str | None = os.environ.get("ANTHROPIC_API_KEY")
    deepseek_api_key: str | None = os.environ.get("DEEPSEEK_API_KEY")
    gemini_api_key: str | None = os.environ.get("GEMINI_API_KEY")

    encryption_key: str | None = os.environ.get("ENCRYPTION_KEY")

    # Storage configuration - local filesystem path for screenshots and files
    storage_path: str | None = os.environ.get("STORAGE_PATH", "./storage")

    valid_origins: list = ["*"]  # Allow all origins in development (includes Chrome extensions)


settings = Settings()

# Configure logging
logger = logging.getLogger("bottest")
logger.setLevel(logging.INFO)
formatter = logging.Formatter("%(asctime)s : %(levelname)s - %(message)s")
console_handler = logging.StreamHandler()
console_handler.setFormatter(formatter)
logger.addHandler(console_handler)
