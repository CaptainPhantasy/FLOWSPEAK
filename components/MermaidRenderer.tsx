import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { Loader2 } from 'lucide-react';

interface MermaidRendererProps {
  chart: string;
  onError?: (error: string) => void;
}

const MermaidRenderer: React.FC<MermaidRendererProps> = ({ chart, onError }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgContent, setSvgContent] = useState<string>('');
  const [isRendering, setIsRendering] = useState(false);

  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      themeVariables: {
        primaryColor: '#eff6ff',
        primaryTextColor: '#0f172a',
        primaryBorderColor: '#93c5fd',
        lineColor: '#64748b',
        secondaryColor: '#f8fafc',
        tertiaryColor: '#ffffff',
        fontFamily: '"DM Sans", system-ui, sans-serif',
      },
      securityLevel: 'loose',
    });
  }, []);

  useEffect(() => {
    const renderChart = async () => {
      if (!chart.trim()) {
        setSvgContent('');
        return;
      }
      setIsRendering(true);

      try {
        const id = `mermaid-${Date.now()}`;
        const { svg } = await mermaid.render(id, chart);
        setSvgContent(svg);
        if (onErrorRef.current) onErrorRef.current('');
      } catch (error: any) {
        console.error('Mermaid Render Failed:', error);
        if (onErrorRef.current) {
          onErrorRef.current(error?.message || 'Syntax error in Mermaid code');
        }
      } finally {
        setIsRendering(false);
      }
    };

    const timeoutId = setTimeout(renderChart, 350);
    return () => clearTimeout(timeoutId);
  }, [chart]);

  return (
    <div className="w-full h-full flex flex-col items-center justify-center overflow-auto bg-[#F8FAFC] p-12 relative">
      {isRendering && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg shadow-sm text-xs font-medium text-slate-600">
          <Loader2 size={13} className="animate-spin text-blue-600" />
          <span>Rendering syntax...</span>
        </div>
      )}
      {svgContent ? (
        <div
          ref={containerRef}
          className="mermaid-svg-container bg-white border border-slate-200 rounded-2xl shadow-sm p-8 min-w-[360px] max-w-full overflow-auto flex items-center justify-center"
          dangerouslySetInnerHTML={{ __html: svgContent }}
        />
      ) : (
        <div className="text-sm text-slate-400">
          Enter valid Mermaid syntax in the left studio panel to render your diagram.
        </div>
      )}
    </div>
  );
};

export default MermaidRenderer;