import type { CaptureState } from "../shared";

export function compactStatus(state: CaptureState, starting = false) {
    const canStop = (starting || state.resourcesActive || ["starting", "waiting-audio", "listening"].includes(state.phase)) && state.phase !== "stopping";
    if (state.phase === "stopping") return { label: "Stopping", detail: state.message, canStop };
    if(state.health?.recovery&&state.health.recovery!=="none")return {label:state.health.title,detail:state.health.message,canStop};
    if(state.health?.status==="quiet")return {label:"Quiet audio",detail:state.health.message,canStop};
    if (state.phase === "error") return { label: "Needs attention", detail: state.message, canStop };
    if (starting || state.phase === "starting") return { label: "Starting", detail: state.message, canStop };
    if (state.transcription?.status === "error") return { label: "Transcription unavailable", detail: state.transcription.message, canStop };
    if (state.phase === "waiting-audio") return { label: "Waiting for audio", detail: state.message, canStop };
    if (state.phase === "listening") return {
        label: state.transcription?.status === "disabled" ? "Listening · audio only" : "Listening",
        detail: state.transcription?.message ?? state.message, canStop,
    };
    return { label: "Listening off", detail: state.message, canStop };
}
