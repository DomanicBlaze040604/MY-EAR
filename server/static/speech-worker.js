// Closing the worker releases the inference engine and its in-memory audio.
import { pipeline, env, Tensor } from "./vendor/dist/transformers.min.js";
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = "/vendor/dist/";
env.backends.onnx.wasm.wasmPaths = new URL("./vendor/dist/", self.location.href).href;
env.backends.onnx.wasm.numThreads = 1;

let model;
self.onmessage = async ({data:{pcm,lang}}) => {
  try {
    model ??= await pipeline("automatic-speech-recognition","whisper-tiny",{
      device:"wasm", dtype:"q8",
      progress_callback(e) {
        if (e.status === "progress" && e.total > 2e6)
          postMessage({progress:"Loading "+(e.file.includes("encoder")?"encoder":"decoder")+" · "+Math.round(e.progress)+"%"});
      },
    });
    if (!pcm) return postMessage({ready:true});
    // Transformers.js 3 defaults to English if no language is specified.
    // Compare Hindi and English first-token scores for each speech window.
    if (lang === "auto") {
      const {input_features} = await model.processor(pcm);
      const decoder_input_ids = new Tensor("int64",BigInt64Array.of(50258n),[1,1]);
      const {logits} = await model.model({input_features,decoder_input_ids});
      lang = logits.data[50276] > logits.data[50259] ? "hi" : "en";
    }
    const out = await model(pcm, {task:"transcribe",language:lang,return_timestamps:true,max_new_tokens:160});
    postMessage({lang,text:out.text,chunks:out.chunks});
  } catch(e) {
    postMessage({error:String(e.message||e).slice(0,210)});
  }
};
