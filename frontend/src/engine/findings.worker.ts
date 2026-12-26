import { inspectAll } from './findings'
import type { Dataset } from './types'

self.onmessage = ({ data }: MessageEvent<Dataset>) => self.postMessage(inspectAll(data))
