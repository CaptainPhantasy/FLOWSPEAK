import React, { useState, useRef } from 'react';
import { Mic, Square, Loader2, Copy } from 'lucide-react';
import { transcribeAudio } from '../services/geminiService';

interface AudioRecorderProps {
  onTranscription: (text: string) => void;
}

const AudioRecorder: React.FC<AudioRecorderProps> = ({ onTranscription }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await processAudio(blob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Could not access microphone. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const processAudio = async (blob: Blob) => {
    setIsProcessing(true);
    try {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        // Remove header "data:audio/webm;base64,"
        const base64Content = base64data.split(',')[1];
        
        const text = await transcribeAudio(base64Content, blob.type);
        onTranscription(text);
      };
    } catch (err) {
      console.error("Transcription failed", err);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {!isRecording && !isProcessing && (
        <button
          onClick={startRecording}
          className="p-2 bg-indigo-600 hover:bg-indigo-500 rounded-full text-white transition-colors"
          title="Start Recording"
        >
          <Mic size={20} />
        </button>
      )}
      {isRecording && (
        <button
          onClick={stopRecording}
          className="p-2 bg-red-600 hover:bg-red-500 rounded-full text-white animate-pulse"
          title="Stop Recording"
        >
          <Square size={20} />
        </button>
      )}
      {isProcessing && (
        <div className="p-2 bg-gray-700 rounded-full text-gray-300">
          <Loader2 size={20} className="animate-spin" />
        </div>
      )}
    </div>
  );
};

export default AudioRecorder;