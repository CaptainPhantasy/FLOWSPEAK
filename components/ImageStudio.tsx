import React, { useState, useRef } from 'react';
import { generateImage, editImage, ImageGenerationParams } from '../services/geminiService';
import { Image as ImageIcon, Wand2, Upload, Trash2, Layers, Download, RefreshCw } from 'lucide-react';

const ImageStudio: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'generate' | 'edit'>('generate');
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultImage, setResultImage] = useState<string | null>(null);

  // Generation States
  const [genPrompt, setGenPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<ImageGenerationParams['aspectRatio']>('1:1');
  const [size, setSize] = useState<ImageGenerationParams['size']>('1K');

  // Edit States
  const [editPrompt, setEditPrompt] = useState('');
  const [uploadedImage, setUploadedImage] = useState<{ base64: string; mime: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleGenerate = async () => {
    if (!genPrompt.trim()) return;
    setIsProcessing(true);
    setResultImage(null);
    try {
      const result = await generateImage({ prompt: genPrompt, aspectRatio, size });
      setResultImage(result);
    } catch (e) {
      alert("Failed to generate image.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEdit = async () => {
    if (!editPrompt.trim() || !uploadedImage) return;
    setIsProcessing(true);
    setResultImage(null);
    try {
      const result = await editImage({
        imageBase64: uploadedImage.base64,
        mimeType: uploadedImage.mime,
        prompt: editPrompt
      });
      setResultImage(result);
    } catch (e) {
      alert("Failed to edit image.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const base64Content = base64String.split(',')[1];
      setUploadedImage({ base64: base64Content, mime: file.type });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="h-full flex flex-col p-4 gap-4 overflow-hidden">
      <div className="flex gap-4 border-b border-gray-800 pb-2">
        <button
          onClick={() => { setActiveTab('generate'); setResultImage(null); }}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'generate' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <ImageIcon size={16} /> Generate (Pro)
          </div>
        </button>
        <button
          onClick={() => { setActiveTab('edit'); setResultImage(null); }}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'edit' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <Wand2 size={16} /> Edit (Flash)
          </div>
        </button>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row gap-6 overflow-hidden">
        {/* Controls Panel */}
        <div className="w-full lg:w-1/3 bg-gray-900/50 p-6 rounded-xl border border-gray-800 overflow-y-auto">
          {activeTab === 'generate' ? (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Prompt</label>
                <textarea
                  value={genPrompt}
                  onChange={(e) => setGenPrompt(e.target.value)}
                  className="w-full h-32 bg-gray-800 border-gray-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none"
                  placeholder="A futuristic city with flying cars, neon lights..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-400 mb-2 flex items-center gap-2"><Layers size={14}/> Size</label>
                    <select
                      value={size}
                      onChange={(e) => setSize(e.target.value as any)}
                      className="w-full bg-gray-800 border-gray-700 rounded-lg p-2 text-white focus:outline-none"
                    >
                      <option value="1K">1K</option>
                      <option value="2K">2K</option>
                      <option value="4K">4K</option>
                    </select>
                 </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-400 mb-2">Aspect Ratio</label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as any)}
                      className="w-full bg-gray-800 border-gray-700 rounded-lg p-2 text-white focus:outline-none"
                    >
                      <option value="1:1">1:1 (Square)</option>
                      <option value="3:4">3:4 (Portrait)</option>
                      <option value="4:3">4:3 (Landscape)</option>
                      <option value="9:16">9:16 (Mobile)</option>
                      <option value="16:9">16:9 (Wide)</option>
                    </select>
                 </div>
              </div>

              <button
                onClick={handleGenerate}
                disabled={isProcessing || !genPrompt}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg font-bold shadow-lg shadow-indigo-900/20 transition-all flex justify-center items-center gap-2"
              >
                {isProcessing && <RefreshCw className="animate-spin" size={18}/>}
                {isProcessing ? 'Generating...' : 'Generate Image'}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
               <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Source Image</label>
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-700 rounded-lg p-8 flex flex-col items-center justify-center cursor-pointer hover:border-indigo-500 hover:bg-gray-800/50 transition-colors"
                >
                    <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} />
                    {uploadedImage ? (
                        <div className="relative w-full aspect-square bg-black rounded overflow-hidden">
                             <img src={`data:${uploadedImage.mime};base64,${uploadedImage.base64}`} className="w-full h-full object-contain" alt="Source" />
                             <button 
                               onClick={(e) => {e.stopPropagation(); setUploadedImage(null);}}
                               className="absolute top-2 right-2 p-1 bg-red-600 rounded-full text-white hover:bg-red-500"
                             >
                                <Trash2 size={14}/>
                             </button>
                        </div>
                    ) : (
                        <div className="text-center text-gray-500">
                            <Upload className="mx-auto mb-2" size={24}/>
                            <p>Click to upload image</p>
                        </div>
                    )}
                </div>
               </div>

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Edit Instruction</label>
                <textarea
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  className="w-full h-32 bg-gray-800 border-gray-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none"
                  placeholder="Add a retro filter, remove background..."
                />
              </div>

              <button
                onClick={handleEdit}
                disabled={isProcessing || !editPrompt || !uploadedImage}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg font-bold shadow-lg shadow-purple-900/20 transition-all flex justify-center items-center gap-2"
              >
                {isProcessing && <RefreshCw className="animate-spin" size={18}/>}
                {isProcessing ? 'Processing...' : 'Apply Edits'}
              </button>
            </div>
          )}
        </div>

        {/* Preview Panel */}
        <div className="flex-1 bg-gray-950 rounded-xl border border-gray-800 flex items-center justify-center relative overflow-hidden group">
            {resultImage ? (
                <>
                <img src={resultImage} alt="Result" className="max-w-full max-h-full object-contain shadow-2xl" />
                <a 
                    href={resultImage} 
                    download={`foundry-${Date.now()}.png`}
                    className="absolute top-4 right-4 bg-gray-900/80 p-2 rounded-lg text-white hover:bg-indigo-600 transition-colors backdrop-blur-sm"
                    title="Download Image"
                >
                    <Download size={20} />
                </a>
                </>
            ) : (
                <div className="text-gray-600 flex flex-col items-center">
                    <div className="w-16 h-16 rounded-full bg-gray-900 flex items-center justify-center mb-4">
                        <ImageIcon className="opacity-20" size={32} />
                    </div>
                    <p>Generated output will appear here</p>
                </div>
            )}
        </div>
      </div>
    </div>
  );
};

export default ImageStudio;