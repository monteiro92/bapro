import React, { useEffect, useRef } from 'react';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, onFinish }) => {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    if (!visible) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type !== 'splash:done') return;

      window.dispatchEvent(new CustomEvent('splash:done'));
      onFinishRef.current();
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [visible]);

  if (!visible) return null;

  return (
    <iframe
      ref={frameRef}
      src="/splash.html"
      title="Animação de abertura Saborô"
      className="fixed inset-0 z-[70] h-[100dvh] w-full border-0"
      style={{ padding: 0, margin: 0 }}
      allow="autoplay"
    />
  );
};
