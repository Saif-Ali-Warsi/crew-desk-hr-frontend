export type CandidateStatus =
  | "APPLIED"
  | "SCREENING"
  | "INTERVIEW"
  | "OFFER"
  | "VERIFIED"
  | "HIRED"
  | "REJECTED";

export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN";

export interface Candidate {
  id: string;
  companyId: string;
  jobId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  designation: string | null;
  employmentType: EmploymentType | null;
  joiningDate: string | null;
  status: CandidateStatus;
  createdAt: string;
  updatedAt: string;
  job: {
    title: string;
  };

  experienceYears?: number | null;
  skills?: string[];
  portfolioUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  resumeUrl?: string | null;

  resume?: { filename: string } | null;

  workExperience?: {
    id: string;
    company: string;
    jobTitle: string;
    startDate: string | null;
    endDate: string | null;
  }[];

  education?: {
    id: string;
    qualification: string;
    institution: string;
    startYear: string | null;
    endYear: string | null;
  }[];

  applicationAnswers?: {
    questionId: string;
    label: string;
    answer: string | string[];
  }[];
}

export interface CandidatePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface CandidatesResponse {
  success: boolean;
  message: string;
  data: {
    items: Candidate[];
    pagination: CandidatePagination;
  };
}
export interface UpdateCandidatePayload {
  jobId?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  designation?: string;
  employmentType?: EmploymentType;
  joiningDate?: string;
  resumeUrl?: string;
  status?: CandidateStatus;
}
