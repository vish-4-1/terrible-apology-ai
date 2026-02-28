'use client';

import { useState } from 'react';

// A fun list of terrible/sarcastic GIFs to cycle through
const funnyGifs = [
  "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZjBqNXVqMWk4bWNxaXF4eWR0ajMwbnMwMHRsMmJ5YTZwZnp0MGMxNyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/3ohA2ZD9EkeK2AyfdK/giphy.gif",
  "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExcHUyMnNjcDRtOGc0MzMwcTVhNXBsdnp1MnBnYWZ0ZmM1eWV4emxtYyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/1lAOemoi0KhPMcbB3s/giphy.gif",
  "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYnQxdnNqOWVjZjNxc3hsdm9yMnp6Mjd5NGpqYnRya21jMGhzdXVyciZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/l41m4ODfe8PwHlsUU/giphy.gif",
  "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExbjJ2Nnp4aXVtc3R2aDVmZnZoc3l0bzcyNWJmZGhycGx0NDc5bzZsNCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/1swY7LHRqVlN0G2zC6/giphy.gif",
  "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExbzF2dWJqNnMyNXV5YTM4MnU4eHB2MzRnYms1YzB6eWF0cmVwbTh6bCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/jPAdK8Nfzzwt2/giphy.gif"
];

export default function Home() {
  const [topic, setTopic] = useState('');
  const [apology, setApology] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<'form' | 'result'>('form');
  const [gifUrl, setGifUrl] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;

    setLoading(true);
    setApology('');
    setError('');

    // Pick a random GIF based on the topic length to keep it pseudo-deterministic
    const randomGif = funnyGifs[topic.length % funnyGifs.length];
    setGifUrl(randomGif);

    try {
      const res = await fetch('/api/apology', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ topic }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate apology');
      }

      setApology(data.apology);
      // Wait a tiny bit and then trigger the view change for a smooth transition
      setTimeout(() => setView('result'), 300);
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Even my error handling is terrible.');
    } finally {
      setLoading(false);
    }
  };

  const resetGenerator = () => {
    setView('form');
    setTopic('');
    setApology('');
    setGifUrl('');
  };

  return (
    <main>
      <div className={`dynamic-container ${view === 'result' ? 'expanded' : ''}`}>

        {view === 'form' ? (
          <div className="glass-card view-form">
            <h1>Apology Generator 🙄💅</h1>
            <p className="subtitle">Because taking real accountability is overrated.</p>

            <form onSubmit={handleSubmit} className="form-group">
              <textarea
                className="input-field"
                rows={4}
                placeholder="What are you apologizing for? (e.g., 'I ate your leftovers 🍕')"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={loading}
              />
              <button
                type="submit"
                className="submit-btn"
                disabled={loading || !topic.trim()}
              >
                {loading ? (
                  <div className="loader">
                    <div className="dot"></div>
                    <div className="dot"></div>
                    <div className="dot"></div>
                  </div>
                ) : (
                  'Generate Terrible Apology 🤦‍♂️'
                )}
              </button>
            </form>

            {error && <div className="error-text">🚨 {error} 🚨</div>}
          </div>
        ) : (
          <div className="glass-card view-result">
            <h2 className="result-title">Your "Apology":</h2>

            {gifUrl && (
              <div className="gif-container">
                <img src={gifUrl} alt="Sarcastic reaction" className="reaction-gif" />
              </div>
            )}

            <div className="apology-text">
              {apology.split(' ').map((word, index) => (
                <span
                  key={index}
                  className="animatic-word"
                  style={{ animationDelay: `${index * 0.15}s` }}
                >
                  {word}&nbsp;
                </span>
              ))}
            </div>

            <button className="reset-btn" onClick={resetGenerator}>
              Apologize for something else 🔙
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
