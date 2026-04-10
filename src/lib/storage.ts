import { WrongQuestionRecord } from "../services/geminiService";

const STORAGE_KEY = "wrong_questions_db";

export const storage = {
  save: (record: WrongQuestionRecord) => {
    const records = storage.getAll();
    records.unshift(record);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  },
  
  getAll: (): WrongQuestionRecord[] => {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  },
  
  delete: (id: string) => {
    const records = storage.getAll();
    const filtered = records.filter(r => r.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  },

  clear: () => {
    localStorage.removeItem(STORAGE_KEY);
  }
};
