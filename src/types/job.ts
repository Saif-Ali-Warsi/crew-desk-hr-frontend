export interface Company {
  name: string;
  logo: string | null;
  website: string | null;
}
export interface Job {
  id: string;
  title: string;
  description: string;
  location: string | null;
  status: "OPEN" | "CLOSED";
  createdAt?: string;
  company?: Company;
  applicationQuestions?: ApplicationQuestion[];
}
export interface JobResponse {
  success: boolean;
  message: string;
  data: Job;
}
export interface JobsResponse {
  success: boolean;
  message: string;
  data: {
    items: Job[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNext: boolean;
      hasPrevious: boolean;
    };
  };
}
export interface JobPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export type QuestionType = "text" | "textarea" | "radio" | "checkbox";

export type ApplicationQuestion = {
  id: string;
  label: string;
  type: QuestionType;
  required: boolean;
  options: string[];
};

export interface CreateJobPayload {
  title: string;
  description: string;
  location?: string;
  applicationQuestions?: ApplicationQuestion[];
}
