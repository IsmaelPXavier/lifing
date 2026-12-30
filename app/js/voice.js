const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

export const voiceSupported = !!Recognition;

const ERRORS = {
  'not-allowed': 'Permita o uso do microfone nas configurações do navegador.',
  'service-not-allowed': 'O reconhecimento de voz está desativado neste aparelho.',
  'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
  network: 'O reconhecimento de voz precisa de internet.',
  'audio-capture': 'Não encontrei o microfone.',
};

// Ouve uma frase. Devolve uma função para cancelar.
export function listen({ onPartial, onFinal, onError, onEnd }) {
  const rec = new Recognition();
  rec.lang = 'pt-BR';
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let cancelled = false;
  let finalText = '';
  rec.onresult = (ev) => {
    const all = Array.from(ev.results);
    const text = all.map((r) => r[0].transcript).join('');
    if (all.every((r) => r.isFinal)) finalText = text;
    onPartial(text);
  };
  rec.onerror = (ev) => {
    if (ev.error !== 'aborted' && !cancelled) onError(ERRORS[ev.error] || 'Não consegui ouvir. Tente de novo.');
  };
  rec.onend = () => {
    if (cancelled) return;
    onEnd();
    if (finalText.trim()) onFinal(finalText.trim());
  };
  rec.start();
  return () => {
    cancelled = true;
    rec.abort();
  };
}
