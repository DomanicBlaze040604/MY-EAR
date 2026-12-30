"""Local OpenTelemetry span export with a strict field allowlist."""
import json

from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import (
    SimpleSpanProcessor,
    SpanExporter,
    SpanExportResult,
)
from opentelemetry.trace import SpanKind, StatusCode


class RequestLog(SpanExporter):
    def export(self, spans):
        for span in spans:
            print(json.dumps({
                "event": "http.server",
                "trace": format(span.context.trace_id, "032x"),
                "span": format(span.context.span_id, "016x"),
                "route": span.attributes["http.route"],
                "status": span.attributes["http.response.status_code"],
                "ms": round((span.end_time - span.start_time) / 1_000_000),
            }), flush=True)
        return SpanExportResult.SUCCESS


# A private provider avoids touching any instrumentation the host installs.
provider = TracerProvider()
provider.add_span_processor(SimpleSpanProcessor(RequestLog()))
tracer = provider.get_tracer("myear.api")


async def trace_api(request, call_next):
    if not request.url.path.startswith("/api/"):
        return await call_next(request)
    with tracer.start_as_current_span(
        "http.request", kind=SpanKind.SERVER, record_exception=False,
        set_status_on_exception=False,
    ) as span:
        code = 500
        try:
            response = await call_next(request)
            code = response.status_code
            ids = span.get_span_context()
            response.headers["X-Request-ID"] = format(ids.trace_id, "032x")
            return response
        finally:
            route = getattr(request.scope.get("route"), "path", "other")
            span.update_name(route)
            span.set_attribute("http.route", route)
            span.set_attribute("http.response.status_code", code)
            if code >= 500:
                span.set_status(StatusCode.ERROR)
