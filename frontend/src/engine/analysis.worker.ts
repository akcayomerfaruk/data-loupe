import {
  analyzeUpload,
  describeError,
  refreshProfile,
  type AnalysisMessage,
  type AnalysisRequest,
} from './analysis'

const send = (message: AnalysisMessage) => self.postMessage(message)

self.onmessage = async ({ data }: MessageEvent<AnalysisRequest>) => {
  try {
    if (data.type === 'refresh') send({ dataset: refreshProfile(data.dataset) })
    else send(await analyzeUpload(data.file, send, data.sheet))
  } catch (error) {
    send({ error: describeError(error) })
  }
}
