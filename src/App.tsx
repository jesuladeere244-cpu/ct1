import * as React from "react";
import { useState, useEffect, useRef } from "react";
import { 
  Camera, 
  Upload, 
  BookOpen, 
  History, 
  Plus, 
  Trash2, 
  Printer, 
  ChevronRight, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  RefreshCw,
  FileText,
  Library,
  Search
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { 
  recognizeQuestion, 
  generateSimilarQuestions, 
  OCRResult, 
  SimilarQuestion, 
  WrongQuestionRecord 
} from "./services/geminiService";
import { storage } from "./lib/storage";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export default function App() {
  const [activeTab, setActiveTab] = useState("recognize");
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrResult, setOcrResult] = useState<OCRResult | null>(null);
  const [similarQuestions, setSimilarQuestions] = useState<SimilarQuestion[]>([]);
  const [records, setRecords] = useState<WrongQuestionRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isGeneratingSimilar, setIsGeneratingSimilar] = useState(false);
  const [knowledgeSearch, setKnowledgeSearch] = useState("");
  const [filterKnowledgePoint, setFilterKnowledgePoint] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRecords(storage.getAll());
  }, []);

  const filteredRecords = React.useMemo(() => {
    if (!filterKnowledgePoint) return records;
    return records.filter(r => r.original.knowledgePoint === filterKnowledgePoint);
  }, [records, filterKnowledgePoint]);

  const knowledgePoints = React.useMemo(() => {
    const stats: Record<string, { count: number; lastSeen: number }> = {};
    records.forEach(record => {
      const kp = record.original.knowledgePoint;
      if (!stats[kp]) {
        stats[kp] = { count: 0, lastSeen: 0 };
      }
      stats[kp].count += 1;
      stats[kp].lastSeen = Math.max(stats[kp].lastSeen, record.timestamp);
    });
    return Object.entries(stats)
      .map(([name, data]) => ({ name, ...data }))
      .filter(kp => kp.name.toLowerCase().includes(knowledgeSearch.toLowerCase()))
      .sort((a, b) => b.lastSeen - a.lastSeen);
  }, [records, knowledgeSearch]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      setIsProcessing(true);
      setOcrResult(null);
      setSimilarQuestions([]);
      
      try {
        const result = await recognizeQuestion(base64);
        setOcrResult(result);
        toast.success("识别成功");
      } catch (error) {
        console.error(error);
        toast.error("识别失败，请重试");
      } finally {
        setIsProcessing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateSimilar = async () => {
    if (!ocrResult) return;
    setIsGeneratingSimilar(true);
    try {
      const questions = await generateSimilarQuestions(ocrResult);
      setSimilarQuestions(questions);
      toast.success("生成成功");
    } catch (error) {
      console.error(error);
      toast.error("生成失败，请重试");
    } finally {
      setIsGeneratingSimilar(false);
    }
  };

  const handleSaveRecord = () => {
    if (!ocrResult || similarQuestions.length === 0) return;
    
    const newRecord: WrongQuestionRecord = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      original: ocrResult,
      similarQuestions: similarQuestions
    };
    
    storage.save(newRecord);
    setRecords(storage.getAll());
    toast.success("已保存到错题本");
    
    // Reset
    setOcrResult(null);
    setSimilarQuestions([]);
  };

  const handleDeleteRecord = (id: string) => {
    storage.delete(id);
    setRecords(storage.getAll());
    toast.success("已删除");
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handlePrint = async () => {
    if (selectedIds.length === 0) {
      toast.error("请先选择要打印的题目");
      return;
    }

    const toastId = toast.loading("正在生成PDF...");
    
    try {
      const selectedRecords = records.filter(r => selectedIds.includes(r.id));
      
      // Create a hidden div for PDF rendering
      const printContainer = document.createElement("div");
      printContainer.style.position = "absolute";
      printContainer.style.left = "-9999px";
      printContainer.style.width = "800px";
      printContainer.style.padding = "40px";
      printContainer.style.backgroundColor = "white";
      printContainer.style.color = "black";
      printContainer.style.fontFamily = "sans-serif";
      
      printContainer.innerHTML = `
        <h1 style="text-align: center; margin-bottom: 30px;">错题举一反三练习本</h1>
        ${selectedRecords.map((record, index) => `
          <div style="margin-bottom: 40px; page-break-inside: avoid;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #eee; padding-bottom: 8px; margin-bottom: 15px;">
              <span style="font-weight: bold; font-size: 18px;">题目 ${index + 1}</span>
              <span style="background: #f3f4f6; padding: 4px 12px; border-radius: 15px; font-size: 14px;">${record.original.knowledgePoint}</span>
            </div>
            
            <div style="margin-bottom: 20px;">
              <p style="font-weight: bold; color: #374151; margin-bottom: 10px;">【原题】</p>
              <div style="padding: 15px; background: #f9fafb; border-radius: 8px; line-height: 1.6;">
                ${record.original.content}
                ${record.original.options?.length ? `<ul style="margin-top: 10px; list-style: none; padding: 0;">${record.original.options.map(opt => `<li style="margin-bottom: 5px;">${opt}</li>`).join("")}</ul>` : ""}
              </div>
            </div>

            <div style="margin-top: 25px;">
              <p style="font-weight: bold; color: #374151; margin-bottom: 15px;">【举一反三】</p>
              ${record.similarQuestions.map((sq, sqIdx) => `
                <div style="margin-bottom: 20px; padding: 15px; border: 1px solid #e5e7eb; border-radius: 8px;">
                  <p style="font-weight: bold; margin-bottom: 8px;">变式题 ${sqIdx + 1}</p>
                  <p style="line-height: 1.6; margin-bottom: 15px;">${sq.content}</p>
                  <div style="background: #fffbeb; padding: 10px; border-radius: 4px; font-size: 14px;">
                    <p style="color: #92400e; font-weight: bold; margin-bottom: 5px;">答案：${sq.answer}</p>
                    <p style="color: #78350f;"><span style="font-weight: bold;">解析：</span>${sq.explanation}</p>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `).join("")}
      `;
      
      document.body.appendChild(printContainer);
      
      const canvas = await html2canvas(printContainer, {
        scale: 2,
        useCORS: true,
        logging: false
      });
      
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const imgProps = pdf.getImageProperties(imgData);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
      pdf.save(`错题本_${new Date().toLocaleDateString()}.pdf`);
      
      document.body.removeChild(printContainer);
      toast.dismiss(toastId);
      toast.success("PDF 已生成");
    } catch (error) {
      console.error(error);
      toast.dismiss(toastId);
      toast.error("生成 PDF 失败");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-20">
      <Toaster position="top-center" />
      
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <BookOpen className="text-white w-5 h-5" />
            </div>
            <h1 className="font-bold text-lg tracking-tight">错题举一反三</h1>
          </div>
          {activeTab === "book" && records.length > 0 && (
            <div className="flex items-center gap-2">
              {filterKnowledgePoint && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-indigo-600"
                  onClick={() => setFilterKnowledgePoint(null)}
                >
                  清除筛选
                </Button>
              )}
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setSelectedIds(selectedIds.length === filteredRecords.length ? [] : filteredRecords.map(r => r.id))}
              >
                {selectedIds.length === filteredRecords.length ? "取消全选" : "全选"}
              </Button>
              <Button size="sm" onClick={handlePrint} disabled={selectedIds.length === 0}>
                <Printer className="w-4 h-4 mr-2" />
                打印 ({selectedIds.length})
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsContent value="recognize" className="mt-0 space-y-6">
            {/* Upload Area */}
            {!ocrResult && !isProcessing && (
              <Card className="border-dashed border-2 border-slate-300 bg-slate-50/50 hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                <CardContent className="flex flex-col items-center justify-center py-12 space-y-4">
                  <div className="bg-white p-4 rounded-full shadow-sm border border-slate-200">
                    <Camera className="w-8 h-8 text-indigo-600" />
                  </div>
                  <div className="text-center">
                    <p className="font-medium text-slate-700">点击拍照或上传错题图片</p>
                    <p className="text-sm text-slate-500 mt-1">支持中文、英文、数学公式识别</p>
                  </div>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept="image/*" 
                    onChange={handleImageUpload} 
                  />
                </CardContent>
              </Card>
            )}

            {/* Processing State */}
            {isProcessing && (
              <Card className="border-none shadow-none bg-transparent">
                <CardContent className="flex flex-col items-center justify-center py-20 space-y-4">
                  <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                  <p className="text-slate-600 animate-pulse">正在智能识别题目内容...</p>
                </CardContent>
              </Card>
            )}

            {/* Recognition Result */}
            {ocrResult && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }} 
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-lg">识别结果</CardTitle>
                        <CardDescription>请确认题目内容是否准确</CardDescription>
                      </div>
                      <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 border-indigo-100">
                        {ocrResult.knowledgePoint}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                      <p className="whitespace-pre-wrap leading-relaxed">{ocrResult.content}</p>
                      {ocrResult.options && ocrResult.options.length > 0 && (
                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                          {ocrResult.options.map((opt, i) => (
                            <div key={i} className="text-sm text-slate-600 bg-white p-2 rounded border border-slate-100">
                              {opt}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 uppercase mb-1">原答案</p>
                        <p className="text-sm text-slate-700 bg-slate-50 p-2 rounded border border-slate-100 min-h-[40px]">
                          {ocrResult.originalAnswer || "未识别到"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500 uppercase mb-1">标准答案</p>
                        <p className="text-sm text-indigo-700 bg-indigo-50/50 p-2 rounded border border-indigo-100 min-h-[40px]">
                          {ocrResult.standardAnswer || "未识别到"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                  <CardFooter className="flex gap-3 border-t pt-4">
                    <Button variant="outline" onClick={() => setOcrResult(null)}>
                      重新上传
                    </Button>
                    <Button className="flex-1 bg-indigo-600 hover:bg-indigo-700" onClick={handleGenerateSimilar} disabled={isGeneratingSimilar}>
                      {isGeneratingSimilar ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          正在生成变式题...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2" />
                          生成举一反三
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </Card>

                {/* Similar Questions */}
                {similarQuestions.length > 0 && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }} 
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between px-1">
                      <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-green-600" />
                        举一反三变式题
                      </h3>
                      <Button variant="ghost" size="sm" className="text-indigo-600" onClick={handleGenerateSimilar}>
                        换一批
                      </Button>
                    </div>
                    
                    {similarQuestions.map((sq, idx) => (
                      <Card key={sq.id} className="overflow-hidden border-l-4 border-l-indigo-500">
                        <CardContent className="pt-6 space-y-4">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className="bg-indigo-100 text-indigo-700 hover:bg-indigo-100 border-none">变式 {idx + 1}</Badge>
                          </div>
                          <p className="leading-relaxed text-slate-800">{sq.content}</p>
                          
                          <div className="bg-amber-50 rounded-lg p-4 border border-amber-100">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5" />
                              <div className="space-y-1">
                                <p className="text-sm font-bold text-amber-900">答案：{sq.answer}</p>
                                <p className="text-sm text-amber-800 leading-relaxed">
                                  <span className="font-bold">易错点分析：</span>
                                  {sq.explanation}
                                </p>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}

                    <Button className="w-full py-6 text-lg font-bold shadow-lg shadow-indigo-200" onClick={handleSaveRecord}>
                      保存到错题本
                    </Button>
                  </motion.div>
                )}
              </motion.div>
            )}
          </TabsContent>

          <TabsContent value="book" className="mt-0 space-y-4">
            {filterKnowledgePoint && (
              <div className="flex items-center justify-between bg-indigo-50 px-4 py-2 rounded-lg border border-indigo-100">
                <p className="text-sm text-indigo-700">
                  正在查看：<span className="font-bold">{filterKnowledgePoint}</span>
                </p>
                <Button variant="ghost" size="sm" className="h-auto p-0 text-indigo-600" onClick={() => setFilterKnowledgePoint(null)}>
                  查看全部
                </Button>
              </div>
            )}
            {filteredRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-4">
                <History className="w-16 h-16 opacity-20" />
                <p>{filterKnowledgePoint ? "该知识点下暂无错题" : "暂无错题记录，快去识别第一道题吧"}</p>
                {!filterKnowledgePoint && (
                  <Button variant="outline" onClick={() => setActiveTab("recognize")}>
                    去识别
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {filteredRecords.map((record) => (
                  <Card key={record.id} className={`transition-all ${selectedIds.includes(record.id) ? 'ring-2 ring-indigo-500 border-indigo-500' : ''}`}>
                    <CardHeader className="p-4 pb-2">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <Checkbox 
                            checked={selectedIds.includes(record.id)} 
                            onCheckedChange={() => toggleSelect(record.id)}
                          />
                          <div>
                            <Badge variant="outline" className="text-[10px] uppercase tracking-wider text-slate-500">
                              {new Date(record.timestamp).toLocaleDateString()}
                            </Badge>
                            <CardTitle className="text-base mt-1 line-clamp-1">{record.original.knowledgePoint}</CardTitle>
                          </div>
                        </div>
                        <Button variant="ghost" size="icon" className="text-slate-400 hover:text-red-500" onClick={() => handleDeleteRecord(record.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <p className="text-sm text-slate-600 line-clamp-2 bg-slate-50 p-2 rounded border border-slate-100">
                        {record.original.content}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex gap-1">
                          {record.similarQuestions.map((_, i) => (
                            <div key={i} className="w-1.5 h-1.5 rounded-full bg-indigo-200" />
                          ))}
                        </div>
                        <Button variant="link" size="sm" className="text-indigo-600 p-0 h-auto" onClick={() => {
                          // View detail logic could go here
                          toast.info("点击打印可查看完整排版");
                        }}>
                          查看详情 <ChevronRight className="w-3 h-3 ml-1" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="knowledge" className="mt-0 space-y-4">
            <div className="relative mb-6">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="搜索知识点..." 
                className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                value={knowledgeSearch}
                onChange={(e) => setKnowledgeSearch(e.target.value)}
              />
            </div>

            {knowledgePoints.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-4">
                <Library className="w-16 h-16 opacity-20" />
                <p>{knowledgeSearch ? "未找到相关知识点" : "暂无知识点记录"}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {knowledgePoints.map((kp) => (
                  <Card key={kp.name} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => {
                    setFilterKnowledgePoint(kp.name);
                    setActiveTab("book");
                    toast.success(`已筛选：${kp.name}`);
                  }}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="bg-indigo-50 p-3 rounded-full">
                          <BookOpen className="w-5 h-5 text-indigo-600" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-800">{kp.name}</h3>
                          <p className="text-xs text-slate-500 mt-1">
                            最后更新: {new Date(kp.lastSeen).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant="secondary" className="bg-slate-100 text-slate-700">
                          {kp.count} 道错题
                        </Badge>
                        <ChevronRight className="w-4 h-4 text-slate-300 ml-auto mt-2" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-6 py-2 z-20">
        <div className="max-w-md mx-auto flex justify-around items-center">
          <button 
            onClick={() => setActiveTab("recognize")}
            className={`flex flex-col items-center gap-1 p-2 transition-colors ${activeTab === "recognize" ? 'text-indigo-600' : 'text-slate-400'}`}
          >
            <Camera className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-widest">错题识别</span>
          </button>
          <button 
            onClick={() => setActiveTab("knowledge")}
            className={`flex flex-col items-center gap-1 p-2 transition-colors ${activeTab === "knowledge" ? 'text-indigo-600' : 'text-slate-400'}`}
          >
            <Library className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-widest">知识点</span>
          </button>
          <button 
            onClick={() => setActiveTab("book")}
            className={`flex flex-col items-center gap-1 p-2 transition-colors ${activeTab === "book" ? 'text-indigo-600' : 'text-slate-400'}`}
          >
            <History className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-widest">错题本</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
