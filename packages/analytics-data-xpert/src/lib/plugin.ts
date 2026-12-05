import { DataXpertAnalyticsClient } from './client'
import { XpertServerPlugin } from '@xpert-ai/plugin-sdk'
import { DataXpertAnalyticsProvider } from './provider'
import { DataXpertAnalyticsIntegration } from './integration'
@XpertServerPlugin({ providers: [DataXpertAnalyticsProvider, DataXpertAnalyticsClient, DataXpertAnalyticsIntegration] })
export class AnalyticsDataXpertPlugin {}
