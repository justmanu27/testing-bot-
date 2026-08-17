// Environment-related types

export interface EnvironmentType {
  id: string;
  name: string;
  url?: string;
  phone_number?: string;
  info?: string;
  isEdit?: boolean;
  isNew?: boolean;
  isDelete?: boolean;
  has_auth_replay?: boolean;
  auth_url?: string;
  status?: string;
  interaction_type?: string;
}

export interface AddEnvironmentData {
  bot_id: string;
  name: string;
  url?: string;
  auth_url?: string;
  has_auth_replay?: boolean;
  phone_number?: string;
  interaction_type?: string;
}
