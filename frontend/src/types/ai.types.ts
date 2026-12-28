export type AIModelStatus = 'integrated' | 'in_development' | 'pending_verification' | 'planned';

export type PlannedAITechnology =
  | 'XLM-RoBERTa'
  | 'E5 v2.1'
  | 'DBSCAN'
  | 'XGBoost'
  | 'YOLO';

export interface PlannedAICapability {
  id: string;
  technology: PlannedAITechnology;
  title: string;
  purpose: string;
  status: AIModelStatus;
  modelIdentifier: string;
  details: string;
}
