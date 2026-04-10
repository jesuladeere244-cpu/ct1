import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface OCRResult {
  content: string;
  options?: string[];
  originalAnswer?: string;
  standardAnswer?: string;
  knowledgePoint: string;
}

export interface SimilarQuestion {
  id: string;
  content: string;
  answer: string;
  explanation: string;
}

export interface WrongQuestionRecord {
  id: string;
  timestamp: number;
  original: OCRResult;
  similarQuestions: SimilarQuestion[];
}

export async function recognizeQuestion(base64Image: string): Promise<OCRResult> {
  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(",")[1] || base64Image,
            },
          },
          {
            text: `请识别图片中的错题内容。
提取以下信息并以JSON格式返回：
1. content: 题目正文文本。
2. options: 如果是选择题，提取选项列表；否则为空数组。
3. originalAnswer: 如果图片中有用户的原答案，请提取；否则为空字符串。
4. standardAnswer: 如果图片中有标准答案，请提取；否则为空字符串。
5. knowledgePoint: 判断该题目所属的核心知识点（如“一元二次方程根的判别式”、“现在完成时态”等）。

JSON格式要求：
{
  "content": "string",
  "options": ["string"],
  "originalAnswer": "string",
  "standardAnswer": "string",
  "knowledgePoint": "string"
}`,
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          content: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          originalAnswer: { type: Type.STRING },
          standardAnswer: { type: Type.STRING },
          knowledgePoint: { type: Type.STRING },
        },
        required: ["content", "options", "originalAnswer", "standardAnswer", "knowledgePoint"],
      },
    },
  });

  return JSON.parse(response.text || "{}") as OCRResult;
}

export async function generateSimilarQuestions(original: OCRResult): Promise<SimilarQuestion[]> {
  const model = "gemini-3.1-pro-preview"; // Use Pro for higher quality question generation
  
  const response = await ai.models.generateContent({
    model,
    contents: `基于以下知识点和原题，生成3道“举一反三”的变式题。
知识点：${original.knowledgePoint}
原题内容：${original.content}
${original.options?.length ? `原题选项：${original.options.join(", ")}` : ""}

要求：
1. 覆盖同一知识点的不同角度或变式。
2. 难度与原题相当或略有梯度。
3. 每道题附带正确答案。
4. 每道题附带解析，解析需侧重“易错点分析”（例如：“本题常见错误是忘记讨论二次项系数为零的情况”）。

以JSON数组格式返回，每个对象包含：
- id: 随机字符串
- content: 题目内容
- answer: 正确答案
- explanation: 易错点解析

JSON格式要求：
[
  {
    "id": "string",
    "content": "string",
    "answer": "string",
    "explanation": "string"
  }
]`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            content: { type: Type.STRING },
            answer: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ["id", "content", "answer", "explanation"],
        },
      },
    },
  });

  return JSON.parse(response.text || "[]") as SimilarQuestion[];
}
