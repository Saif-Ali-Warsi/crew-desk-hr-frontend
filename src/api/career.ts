import api from "./axios";

export interface ApplyJobPayload {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  experienceYears?: number;
  skills?: string[];
  workExperience?: {
    company: string;
    jobTitle: string;
    startDate?: string;
    endDate?: string;
  }[];
  education?: {
    qualification: string;
    institution: string;
    startYear?: string;
    endYear?: string;
  }[];
  applicationAnswers?: { questionId: string; answer: string | string[] }[];
}

export interface ApplyJobResponse {
  success: boolean;
  message: string;
  data: {
    id: string;
    companyId: string;
    jobId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    designation: string | null;
    employmentType: string | null;
    joiningDate: string | null;
    resumeUrl: string | null;
    status: string;
    createdAt: string;
    updatedAt: string;
    portfolioUrl: string | null;
    linkedinUrl: string | null;
    githubUrl: string | null;
    experienceYears: number | null;
    skills: string[];
  };
}

export const applyForJob = async (
  jobId: string,
  payload: ApplyJobPayload,
  resume?: File | null,
): Promise<ApplyJobResponse> => {
  const url = `/careers/jobs/${jobId}/apply`;

  if (resume) {
    const body = new FormData();
    body.append("application", JSON.stringify(payload));
    body.append("resume", resume);

    const response = await api.post<ApplyJobResponse>(url, body, {
      headers: { "Content-Type": undefined },
    });

    return response.data;
  }

  const response = await api.post<ApplyJobResponse>(url, payload);
  return response.data;
};
