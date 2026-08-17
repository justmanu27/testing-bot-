import json
import traceback
from time import time

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.status import HTTP_500_INTERNAL_SERVER_ERROR

from src.settings import logger


class AuthorizationHeaderMiddleware(BaseHTTPMiddleware):
    """
    Simplified middleware for single-tenant mode.
    Sets a default system actor for all requests.
    """

    async def dispatch(self, request: Request, call_next):
        # Set default actor for all requests (single-tenant, no auth)
        request.state.actor = {"id": "system"}
        return await call_next(request)


class LoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Store the original receive method
        original_receive = request.receive

        # Create a new receive method that stores the body
        body = b""

        async def receive():
            nonlocal body
            message = await original_receive()
            if message["type"] == "http.request":
                body += message.get("body", b"")
            return message

        # Replace the receive method
        request._receive = receive

        try:
            start_time = time()

            response = await call_next(request)

            process_time = (time() - start_time) * 1000
            formatted_process_time = "{0:.2f}".format(process_time)
            logger.info(
                f"Path={request.method} {request.url.path} Completed={formatted_process_time}ms"
                f" Status={response.status_code}"
            )

            return response

        except Exception as e:
            logger.exception(traceback.format_exc())

            try:
                request_body = body.decode()
                request_data = json.loads(request_body)
                # for each key in the request data, set the value max length to 100 characters
                for key, value in request_data.items():
                    if isinstance(value, str) and len(value) > 100:
                        request_data[key] = value[:100]

            except json.JSONDecodeError:
                request_data = "Unable to parse request body as JSON."

            actor = getattr(request.state, "actor", "Unknown")

            # Log the error (notifications removed - add your own integration here if needed)
            logger.error(
                f"Internal Server Error ({request.method} {request.url.path}): {e} | "
                f"Actor: {actor} | Request Data: {request_data}"
            )
            return JSONResponse({"status": f"Internal Server Error: {e}"}, status_code=HTTP_500_INTERNAL_SERVER_ERROR)
