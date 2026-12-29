import httpx
from bhashini import translate


def test_translation():
    def handler(r):
        if r.url.host == "meity-auth.ulcacontrib.org":
            return httpx.Response(
                200,
                json={
                    "pipelineInferenceAPIEndPoint": {
                        "callbackUrl": "https://test.invalid/translate",
                        "inferenceApiKey": {"name": "Authorization", "value": "mock"},
                    },
                    "pipelineResponseConfig": [{"config": [{"serviceId": "svc"}]}],
                },
            )
        assert r.headers["Authorization"] == "mock"
        assert r.url.host == "test.invalid"
        return httpx.Response(
            200, json={"pipelineResponse": [{"output": [{"target": "नमस्ते"}]}]}
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        assert (
            translate(
                "Hello",
                client,
                {
                    "BHASHINI_KEY": "test",
                    "BHASHINI_USER": "test",
                    "BHASHINI_PIPELINE": "test",
                    "BHASHINI_HOST": "test.invalid",
                },
            )
            == "नमस्ते"
        )
