import React, { useEffect, useState } from 'react';

// The resumes that cycle through the deck
const resumes = [
  { name: 'Software Engineer', score: 78, offset: 'translate(-16px, 4px)' },
  { name: 'Frontend Developer', score: 92, offset: 'translate(14px, -4px)' },
  { name: 'Data Scientist', score: 86, offset: 'translate(-8px, 12px)' },
];

export default function AnimatedResumeAnalysis() {
  const [activeResume, setActiveResume] = useState(0);
  const [score, setScore] = useState(0);

  // 1. Deck rotation timer: Cycles to the next card every 3.6 seconds
  useEffect(() => {
    const rotation = window.setInterval(() => {
      setActiveResume((current) => (current + 1) % resumes.length);
    }, 3600);
    return () => window.clearInterval(rotation);
  }, []);

  // 2. Score counter animation: Ticks upward from 0 to target score for the active card
  useEffect(() => {
    setScore(0);
    const target = resumes[activeResume].score;
    let currentScore = 0;
    const intervalTime = Math.max(12, Math.floor(1100 / target));
    const counter = window.setInterval(() => {
      currentScore += 1;
      if (currentScore >= target) {
        setScore(target);
        window.clearInterval(counter);
      } else {
        setScore(currentScore);
      }
    }, intervalTime);

    return () => {
      window.clearInterval(counter);
    };
  }, [activeResume]);

  return (
    <div className="resume-analysis-motion relative w-full min-h-[500px] rounded-2xl border-0 bg-transparent p-2 sm:p-4 shadow-none select-none">
      {/* 3D Stacked Card Container (Enlarged) */}
      <div className="relative mx-auto h-[430px] sm:h-[450px] w-full max-w-[430px] sm:max-w-[450px]">
        {resumes.map((resume, index) => {
          // Calculate cyclic depth index (0 = front, 1 = middle, 2 = back)
          const position = (index - activeResume + resumes.length) % resumes.length;
          const isActive = position === 0;

          // Compute 3D perspective transforms
          const style =
            position === 0
              ? { transform: `${resume.offset} scale(1)`, opacity: 1, zIndex: 3 }
              : position === 1
              ? { transform: `${resume.offset} translateY(20px) scale(.94)`, opacity: 0.65, zIndex: 2 }
              : { transform: `${resume.offset} translateY(40px) scale(.88)`, opacity: 0.35, zIndex: 1 };

          return (
            <div
              key={resume.name}
              style={style}
              className="absolute inset-x-0 top-0 rounded-2xl border-0 bg-white p-7 sm:p-9 text-slate-950 shadow-2xl transition-all duration-1000 ease-out"
            >
              {/* Laser Scan Beam (Only on active top card) */}
              {isActive && (
                <div className="laser-scan-line absolute left-8 right-8 top-1/2 z-10 h-px bg-[#0284C7]/90" />
              )}

              {/* Card Header: Job Title & ATS Score Counter */}
              <div className="flex items-start justify-between pb-5 border-b border-slate-100/90">
                <div>
                  <p className="text-lg sm:text-xl font-bold text-[#0F172A]">{resume.name}</p>
                  <div className="mt-3 h-2.5 w-28 rounded-full bg-sky-100" />
                </div>
                <div className="text-right text-xs text-slate-500">
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400 font-medium">ATS estimate</span>
                  <strong className="mt-0.5 block text-2xl sm:text-3xl font-black text-[#0284C7]">
                    {isActive ? `${score}/100` : '--/100'}
                  </strong>
                </div>
              </div>

              {/* Skeleton Resume Lines (Sections, Paragraphs, Skills) */}
              <div className="mt-6 space-y-6">
                {/* Section 1 */}
                <div>
                  <div className="h-2.5 w-32 rounded bg-slate-800" />
                  <div className="mt-3 h-2.5 w-full rounded bg-slate-200" />
                  <div className="mt-2 h-2.5 w-5/6 rounded bg-slate-200" />
                </div>

                {/* Section 2 */}
                <div>
                  <div className="h-2.5 w-28 rounded bg-slate-800" />
                  <div className="mt-3 h-2.5 w-full rounded bg-slate-200" />
                  <div className="mt-2 h-2.5 w-4/5 rounded bg-slate-200" />
                </div>

                {/* Section 3: Skill Pills */}
                <div>
                  <div className="h-2.5 w-24 rounded bg-slate-800" />
                  <div className="mt-3 flex gap-2.5">
                    <span className="h-7 w-20 rounded-lg bg-sky-50 border border-sky-100" />
                    <span className="h-7 w-24 rounded-lg bg-sky-50 border border-sky-100" />
                    <span className="h-7 w-16 rounded-lg bg-sky-50 border border-sky-100" />
                  </div>
                </div>
              </div>

              {/* Live ATS Progress Bar (Synchronized with score counter) */}
              <div className="mt-8 h-2.5 overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className="h-full rounded-full bg-[#0284C7] transition-all duration-75"
                  style={{ width: isActive ? `${score}%` : '0%' }}
                />
              </div>

              {/* Status Caption */}
              <p className="mt-3.5 text-xs sm:text-sm text-slate-500 font-medium">
                {isActive ? `Analyzing ${resume.name.toLowerCase()} resume` : 'Queued for analysis'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Bottom Pagination Dots */}
      <div className="flex justify-center gap-2.5 mt-8">
        {resumes.map((resume, index) => (
          <span
            key={resume.name}
            className={`h-2 rounded-full transition-all duration-500 ${
              index === activeResume ? 'w-10 bg-[#0284C7]' : 'w-2 bg-slate-300'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
