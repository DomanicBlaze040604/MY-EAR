"""Opt-in BHASHINI translation proof of concept. No connection to patient or room data."""

import os
import httpx

CONFIG = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline"


def translate(text, client, settings):
    language = {"sourceLanguage": "en", "targetLanguage": "hi"}
    task = {"taskType": "translation", "config": {"language": language}}
    result = client.post(
        CONFIG,
        headers={
            "userID": settings["BHASHINI_USER"],
            "ulcaApiKey": settings["BHASHINI_KEY"],
        },
        json={
            "pipelineTasks": [task],
            "pipelineRequestConfig": {"pipelineId": settings["BHASHINI_PIPELINE"]},
        },
    )
    result.raise_for_status()
    config = result.json()
    endpoint = config["pipelineInferenceAPIEndPoint"]
    url = httpx.URL(endpoint["callbackUrl"])
    if url.scheme != "https" or url.host != settings["BHASHINI_HOST"]:
        raise ValueError("Unexpected inference host")
    auth = endpoint["inferenceApiKey"]
    service = config["pipelineResponseConfig"][0]["config"][0]["serviceId"]
    payload = {
        "pipelineTasks": [
            {
                "taskType": "translation",
                "config": {"language": language, "serviceId": service},
            }
        ],
        "inputData": {"input": [{"source": text}]},
    }
    response = client.post(url, headers={auth["name"]: auth["value"]}, json=payload)
    response.raise_for_status()
    return response.json()["pipelineResponse"][0]["output"][0]["target"]


if __name__ == "__main__":
    with httpx.Client(timeout=20) as client:
        print(translate("Please write down the platform number.", client, os.environ))
