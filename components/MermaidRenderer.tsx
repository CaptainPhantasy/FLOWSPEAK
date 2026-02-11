import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

interface MermaidRendererProps {
  chart: string;
  onError?: (error: string) => void;
}

const MermaidRenderer: React.FC<MermaidRendererProps> = ({ chart, onError }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgContent, setSvgContent] = useState<string>('');
  const [isRendering, setIsRendering] = useState(false);

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'default', 
      securityLevel: 'loose',
      fontFamily: 'Inter, sans-serif',
    });
  }, []);

  useEffect(() => {
    const renderChart = async () => {
      if (!chart || !containerRef.current) return;
      setIsRendering(true);

      try {
        const id = `mermaid-${Date.now()}`;
        const { svg } = await mermaid.render(id, chart);
        setSvgContent(svg);
        if (onError) onError(''); // Clear errors on success
      } catch (error: any) {
        console.error('Mermaid Render Failed:', error);
        setSvgContent('');
        if (onError) onError(error.message || 'Syntax error in Mermaid code');
      } finally {
        setIsRendering(false);
      }
    };

    const timeoutId = setTimeout(renderChart, 500); // Debounce rendering
    return () => clearTimeout(timeoutId);
  }, [chart, onError]);

  return (
    <div className="w-full h-full flex flex-col items-center justify-center overflow-auto p-4">
      {isRendering && <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 bg-blue-100 text-blue-700 rounded-full text-xs font-medium shadow-sm animate-pulse border border-blue-200">Rendering Diagram...</div>}
      {svgContent ? (
        <div
          ref={containerRef}
          className="w-full h-full flex items-center justify-center mermaid-svg-container"
          dangerouslySetInnerHTML={{ __html: svgContent }}
        />
      ) : (
        <div className="text-slate-400 italic">Waiting for valid diagram code...</div>
      )}
    </div>
  );
};

export default MermaidRenderer;