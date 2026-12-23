export type MobileTab = 'classroom' | 'interview' | 'library' | 'settings';
export type AsrMode = 'web_speech' | 'cloud_api';

export interface MobileSettings {
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
  asrMode: AsrMode;
  asrApiKey: string;
  asrBaseUrl: string;
  asrModel: string;
  asrLanguage: string; // 'zh-CN' | 'en-US'
  glossaryTerms: string;
}

export interface TranscriptItem {
  id: string;
  speaker: 'speaker' | 'self';
  text: string;
  timestamp: string;
}

export interface AnswerItem {
  id: string;
  question: string;
  answer: string;
  status: 'streaming' | 'done' | 'error';
  createdAt: string;
}

export interface StarCard {
  id: string;
  project: string;
  tag: string;
  situation: string;
  task: string;
  action: string;
  result: string;
}

export interface MockEntry {
  id: string;
  question: string;
  userAnswer: string;
  feedback: string;
  createdAt: string;
}

export interface InterviewProfile {
  jd: string;
  resume: string;
  selfIntro: string;
  privateMemo: string;
  starCards: StarCard[];
  answerLanguage: 'zh' | 'en';
  mockHistory: MockEntry[];
}

export interface MobileSession {
  id: string;
  title: string;
  mode: 'classroom' | 'interview';
  createdAt: string;
  updatedAt: string;
  transcripts: TranscriptItem[];
  answers: AnswerItem[];
  notes: string;
  minutesMarkdown: string;
  finalReport: string;
}
