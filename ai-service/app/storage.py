import boto3
from botocore.client import Config

from app.config import settings


def get_storage_client():
    return boto3.client(
        "s3",
        endpoint_url=settings.storage_endpoint,
        aws_access_key_id=settings.storage_access_key,
        aws_secret_access_key=settings.storage_secret_key,
        region_name=getattr(settings, "storage_region", "us-east-1"),
        config=Config(signature_version="s3v4"),
    )
