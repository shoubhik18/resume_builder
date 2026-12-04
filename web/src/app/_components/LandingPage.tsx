import React from 'react';
import { useApp } from '@/context';
import { BrandLogo } from '@/components/common/BrandLogo';
import AnimatedContent from './AnimatedContent';
import AnimatedResumeAnalysis from './AnimatedResumeAnalysis';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Sparkles
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { navigateTo } = useApp();

  return (
    <div className="bg-[#FAFBFD] text-slate-900 overflow-x-hidden relative">
      {/* Global Ambient Floating Atmospheric Background Orbs */}
      <div
        className="fixed -top-40 -left-40 w-[600px] h-[600px] bg-sky-200/20 rounded-full blur-[120px] pointer-events-none -z-10"
      />
      <div
        className="fixed top-1/2 -right-40 w-[550px] h-[550px] bg-teal-100/25 rounded-full blur-[130px] pointer-events-none -z-10"
      />

      {/* Hero Section */}
      <section
        className="relative pt-12 sm:pt-16 pb-20 px-4 sm:px-6 lg:px-8 max-w-[1280px] mx-auto overflow-visible"
      >
        {/* Ambient background glow */}
        <div
          className="absolute top-1/4 right-10 w-[500px] h-[500px] bg-sky-100/40 rounded-full blur-3xl pointer-events-none -z-10"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Headline, Subtitle, CTAs & Feature Pills */}
          <AnimatedContent
            distance={80}
            direction="vertical"
            duration={0.8}
            ease="power3.out"
            trigger="mount"
            className="lg:col-span-6 space-y-6 text-left"
          >
            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-[58px] xl:text-[62px] font-black text-[#0F172A] tracking-[-0.035em] leading-[1.08]">
              Open source <br />
              <span className="text-[#0284C7]">AI Resume Builder</span> <br />
              that lands you tech <br />
              jobs
            </h1>

            {/* Subtitle */}
            <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed font-normal">
              Create ATS-optimized tech resumes in under 10 minutes. 3x your interview chances with AI-powered resume tailoring.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                onClick={() => navigateTo('upload')}
                className="px-6 py-3.5 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-[15px] font-bold rounded-xl shadow-md shadow-sky-500/25 flex items-center gap-2 transition-all cursor-pointer"
              >
                <span>Create Resume</span>
                <ArrowRight size={17} />
              </button>
            </div>

            {/* Feature Badge Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-50 text-[#0284C7] border border-sky-200/70 shadow-2xs">
                AI-Powered
              </span>
              <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shadow-2xs">
                ATS-Optimized
              </span>
              <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200/70 shadow-2xs">
                100% Free
              </span>
              <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200/70 shadow-2xs">
                Privacy-First
              </span>
            </div>
          </AnimatedContent>

          {/* Right Column: 3D Animated Resume Analysis Deck */}
          <AnimatedContent
            distance={80}
            direction="vertical"
            duration={0.8}
            ease="power3.out"
            delay={0.15}
            trigger="mount"
            className="lg:col-span-6 w-full flex items-center justify-center border-0 p-0 shadow-none relative"
          >
            {/* Floating Accent Pill */}
            <div
              className="absolute -top-4 -right-2 z-20 hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-sky-200 shadow-lg text-[11px] font-bold text-[#0284C7]"
            >
              <Sparkles size={13} className="text-[#0284C7]" />
              <span>Real-time ATS Score: 94%</span>
            </div>

            <AnimatedResumeAnalysis />
          </AnimatedContent>
        </div>
      </section>

      {/* Section 1: The Resume Builder That Gets You Hired Banner */}
      <section
        id="platform"
        className="relative py-24 sm:py-28 bg-white border-y border-slate-200/80 scroll-mt-20 overflow-hidden"
      >
        {/* Soft atmospheric ambient radial glow blurs */}
        <div
          className="absolute top-1/2 -left-20 -translate-y-1/2 w-[450px] h-[450px] bg-sky-100/35 rounded-full blur-3xl pointer-events-none"
        />
        <div
          className="absolute top-1/2 -right-20 -translate-y-1/2 w-[450px] h-[450px] bg-sky-200/25 rounded-full blur-3xl pointer-events-none"
        />

        <AnimatedContent
          distance={80}
          direction="vertical"
          duration={0.8}
          ease="power3.out"
          threshold={0.1}
          className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6"
        >
          {/* Centered Bold Dual-Tone Headline matching landing page theme */}
          <div className="space-y-1 pt-1">
            <h2 className="text-4xl sm:text-5xl lg:text-[62px] font-black tracking-[-0.035em] leading-[1.12]">
              <span className="block text-[#0F172A]">The Resume Builder</span>
              <span className="block text-[#0284C7]">That Gets You Hired</span>
            </h2>
          </div>

          {/* Centered Subtitle */}
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-normal pt-1">
            Smart AI tools that optimize your resume for each job, increasing your interview chances by up to 3x
          </p>

          {/* Three Horizontal Accent Indicator Bars */}
          <div
            className="flex items-center justify-center gap-3 pt-6"
          >
            <span className="w-12 h-1 rounded-full bg-[#0284C7]" />
            <span className="w-12 h-1 rounded-full bg-[#0D9488]" />
            <span className="w-12 h-1 rounded-full bg-[#38BDF8]" />
          </div>
        </AnimatedContent>
      </section>

      {/* Section 2: Resume Performance Scoring */}
      <section
        id="students"
        className="py-24 bg-[#FAFBFD] border-b border-slate-200/80 scroll-mt-20 relative overflow-hidden"
      >
        {/* Ambient background glow */}
        <div
          className="absolute top-1/2 -left-20 -translate-y-1/2 w-[450px] h-[450px] bg-sky-100/35 rounded-full blur-3xl pointer-events-none -z-10"
        />

        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Column: Headline, Pill, Subtitle & Feature Checklist */}
            <AnimatedContent
              distance={80}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              threshold={0.1}
              className="lg:col-span-5 space-y-6"
            >
              {/* Badge Pill */}
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-50 text-[#0284C7] border border-sky-200/80 shadow-2xs">
                <span>3x higher response rates</span>
                <span className="text-[#0284C7]">✩</span>
              </div>

              {/* Multi-line Headline with Brand Accent */}
              <div className="space-y-3">
                <h2 className="text-3xl sm:text-4xl lg:text-[46px] font-black tracking-[-0.035em] leading-[1.12]">
                  <span className="block text-[#0F172A]">Resume</span>
                  <span className="block text-[#0F172A]">Performance</span>
                  <span className="block text-[#0284C7]">Scoring</span>
                </h2>
                <div className="w-14 h-1 rounded-full bg-[#0284C7]" />
              </div>

              {/* Subtitle */}
              <p className="text-base text-slate-600 leading-relaxed font-normal">
                Get detailed insights into your resume's effectiveness with our comprehensive scoring system. Track key metrics, identify areas for improvement, and optimize your resume to stand out to employers and ATS systems.
              </p>

              {/* Checkmarks List */}
              <div className="space-y-3.5 pt-2">
                {[
                  'ATS compatibility scoring',
                  'Keyword optimization insights',
                  'Detailed improvement recommendations'
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center shrink-0">
                      <Check size={13} strokeWidth={3} />
                    </div>
                    <span className="text-sm font-medium text-slate-700">{item}</span>
                  </div>
                ))}
              </div>

              {/* Action Button */}
              <div className="pt-2">
                <button
                  onClick={() => navigateTo('upload')}
                  className="px-6 py-3.5 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-sm font-bold rounded-xl shadow-md shadow-sky-500/25 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <span>Test Your Resume Score</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </AnimatedContent>

            {/* Right Column: Performance Scoring Mockup Window */}
            <AnimatedContent
              distance={80}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              delay={0.1}
              threshold={0.1}
              className="lg:col-span-7 relative"
            >
              {/* Floating Badge */}
              <div
                className="absolute -top-3.5 right-6 z-20 hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-emerald-200 text-emerald-800 text-[11px] font-bold shadow-md"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Verified ATS Format • Grade A</span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden text-left relative">
                {/* Window Header Bar */}
                <div className="bg-slate-50/95 border-b border-slate-200/80 px-4 py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5 mr-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <span className="font-bold text-slate-800 text-xs">Get Hired</span>
                    <span className="text-slate-400 font-normal">|</span>
                    <span className="text-slate-500 font-medium text-[11px]">Resume Auditor</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded text-[11px] font-medium bg-white border border-slate-200 text-slate-700 shadow-2xs">
                      Import
                    </span>
                    <span className="px-2.5 py-1 rounded text-[11px] font-medium bg-white border border-slate-200 text-slate-700 shadow-2xs">
                      Download
                    </span>
                    <span className="px-3 py-1 rounded text-[11px] font-bold bg-[#0284C7] text-white shadow-2xs">
                      Save
                    </span>
                  </div>
                </div>

                {/* Split Workspace: Scoring Report on Left, Resume Document on Right */}
                <div className="grid grid-cols-1 md:grid-cols-12 min-h-[440px] bg-white">
                  {/* Left Half: Audit & Metrics Panel (7 cols) */}
                  <div className="md:col-span-7 p-4 border-r border-slate-100 flex flex-col justify-between space-y-3.5 bg-[#FAFBFD]">
                    <div className="space-y-3.5">
                      {/* Overall Score Circle & Summary Banner */}
                      <div className="p-3.5 bg-sky-50/50 rounded-xl border border-sky-100 flex items-center gap-3.5">
                        {/* Circular Progress Gauge */}
                        <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                          <svg className="w-16 h-16 -rotate-90" viewBox="0 0 36 36">
                            <path
                              className="text-slate-200"
                              strokeWidth="3.5"
                              stroke="currentColor"
                              fill="none"
                              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            />
                            <path
                              className="text-[#0284C7]"
                              strokeDasharray="88, 100"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              stroke="currentColor"
                              fill="none"
                              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            />
                          </svg>
                          <span className="absolute text-sm font-extrabold text-slate-900">88%</span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug">
                          Strong technical skills, diverse data science and development experience, and impressive project portfolio demonstrate high potential for data science roles.
                        </p>
                      </div>

                      {/* Key Improvements */}
                      <div className="space-y-1.5">
                        <h4 className="text-xs font-bold text-slate-800">Key Improvements</h4>
                        <div className="rounded-xl bg-white border border-slate-100 p-2.5 space-y-1.5 text-[11px] text-slate-600 shadow-2xs">
                          <div className="flex items-start gap-1.5">
                            <span className="text-[#0284C7] font-bold mt-0.5">•</span>
                            <span>Add more specific certifications in data science</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <span className="text-[#0284C7] font-bold mt-0.5">•</span>
                            <span>Include more details about the impact of projects in professional settings</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <span className="text-[#0284C7] font-bold mt-0.5">•</span>
                            <span>Consider adding a brief professional summary to highlight key strengths</span>
                          </div>
                        </div>
                      </div>

                      {/* Completeness Section */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-800">Completeness</h4>

                        {/* Metric 1 */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-700">contactInformation</span>
                            <span className="font-bold text-[#0284C7] bg-sky-50 border border-sky-100 px-1.5 py-0.2 rounded text-[10px]">
                              95/100
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-[#0284C7] rounded-full" style={{ width: '95%' }} />
                          </div>
                          <p className="text-[10px] text-slate-400">
                            Complete contact details including email, phone, LinkedIn, and GitHub
                          </p>
                        </div>

                        {/* Metric 2 */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-700">detailLevel</span>
                            <span className="font-bold text-[#0284C7] bg-sky-50 border border-sky-100 px-1.5 py-0.2 rounded text-[10px]">
                              90/100
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-[#0284C7] rounded-full" style={{ width: '90%' }} />
                          </div>
                          <p className="text-[10px] text-slate-400">
                            Comprehensive resume with detailed work experiences
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Prompt Bar */}
                    <div className="pt-1">
                      <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs">
                        <input
                          type="text"
                          readOnly
                          value="Ask me anything about your resume..."
                          className="flex-1 text-xs text-slate-400 bg-transparent px-2.5 focus:outline-none"
                        />
                        <button
                          onClick={() => navigateTo('upload')}
                          className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Half: Live Document Rendering Preview (5 cols) */}
                  <div className="hidden md:block md:col-span-5 p-4 bg-white text-[10px] space-y-2.5 font-sans select-none overflow-hidden border-l border-slate-50">
                    {/* Resume Header */}
                    <div className="border-b border-slate-200 pb-2">
                      <h4 className="font-black text-sm text-slate-900 tracking-tight">Alex O</h4>
                      <p className="text-[9px] text-slate-500">Vancouver • alex@gmail.com • 604-400-4034 • linkedin.com/in/alex</p>
                    </div>

                    {/* Skills Block */}
                    <div className="space-y-1">
                      <span className="font-bold uppercase tracking-wider text-[9px] text-[#0284C7] block">Skills</span>
                      <p className="text-slate-600 leading-tight">
                        <strong className="text-slate-800">Programming Languages:</strong> Python, R, SQL, JavaScript, TypeScript
                      </p>
                      <p className="text-slate-600 leading-tight">
                        <strong className="text-slate-800">Libraries:</strong> Pandas, NumPy, Scikit-learn, TensorFlow, Keras, PyTorch
                      </p>
                      <p className="text-slate-600 leading-tight">
                        <strong className="text-slate-800">Tools:</strong> Jupyter, Spark, Databricks, Docker, Git, Power BI
                      </p>
                    </div>

                    {/* Experience Block */}
                    <div className="space-y-1.5 pt-1">
                      <span className="font-bold uppercase tracking-wider text-[9px] text-[#0284C7] block">Experience</span>

                      <div>
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>Junior Data Analyst</span>
                        </div>
                        <p className="text-[9px] text-slate-400 font-medium">UBC Procurement</p>
                        <div className="h-1.5 w-full bg-slate-100 rounded mt-1" />
                        <div className="h-1.5 w-11/12 bg-slate-100 rounded mt-1" />
                      </div>

                      <div className="pt-1">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>Full-stack Developer</span>
                        </div>
                        <p className="text-[9px] text-slate-400 font-medium">Plug Vancouver</p>
                        <div className="h-1.5 w-full bg-slate-100 rounded mt-1" />
                        <div className="h-1.5 w-4/5 bg-slate-100 rounded mt-1" />
                      </div>

                      <div className="pt-1">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>Founder & Owner</span>
                        </div>
                        <p className="text-[9px] text-slate-400 font-medium">Hightide Digital</p>
                        <div className="h-1.5 w-full bg-slate-100 rounded mt-1" />
                      </div>
                    </div>

                    {/* Projects Block */}
                    <div className="space-y-1 pt-1">
                      <span className="font-bold uppercase tracking-wider text-[9px] text-[#0284C7] block">Projects</span>
                      <p className="font-semibold text-slate-800 text-[9.5px]">A Predictive Model of Credit Card Default Risks</p>
                      <div className="h-1.5 w-10/12 bg-slate-100 rounded" />
                    </div>
                  </div>
                </div>
              </div>
            </AnimatedContent>
          </div>
        </div>
      </section>

      {/* Section 3: AI-Powered Resume Assistant */}
      <section
        id="colleges"
        className="py-24 bg-white border-y border-slate-200/80 scroll-mt-20 relative overflow-hidden"
      >
        {/* Ambient background glow */}
        <div
          className="absolute top-1/3 -right-24 w-[450px] h-[450px] bg-sky-100/35 rounded-full blur-3xl pointer-events-none -z-10"
        />

        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Column: Headline, Pill, Subtitle & Checkmarks */}
            <AnimatedContent
              distance={80}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              threshold={0.1}
              className="lg:col-span-5 space-y-6"
            >
              {/* Badge Pill */}
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-50 text-[#0284C7] border border-sky-200/80 shadow-2xs">
                <span>90% more effective bullets</span>
                <span className="text-[#0284C7]">✩</span>
              </div>

              {/* Main Headline */}
              <div className="space-y-3">
                <h2 className="text-3xl sm:text-4xl lg:text-[46px] font-black tracking-[-0.035em] leading-[1.12]">
                  <span className="block text-[#0F172A]">AI-Powered</span>
                  <span className="block text-[#0284C7]">Resume Assistant</span>
                </h2>
                <div className="w-14 h-1 rounded-full bg-[#0284C7]" />
              </div>

              {/* Subtitle */}
              <p className="text-base text-slate-600 leading-relaxed font-normal">
                Get real-time feedback and suggestions from our advanced AI assistant. Optimize your resume content, improve your bullet points, and ensure your skills stand out to recruiters and ATS systems.
              </p>

              {/* Feature Checkmarks List */}
              <div className="space-y-3.5 pt-2">
                {[
                  'Smart content suggestions based on your experience',
                  'Real-time feedback on your resume',
                  'Industry-specific optimization'
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center shrink-0">
                      <Check size={13} strokeWidth={3} />
                    </div>
                    <span className="text-sm font-medium text-slate-700">{item}</span>
                  </div>
                ))}
              </div>

              {/* CTA Action Button */}
              <div className="pt-2">
                <button
                  onClick={() => navigateTo('upload')}
                  className="px-6 py-3.5 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-sm font-bold rounded-xl shadow-md shadow-sky-500/25 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <span>Launch AI Assistant</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </AnimatedContent>

            {/* Right Column: AI Assistant Editor & Live Resume Mockup */}
            <AnimatedContent
              distance={80}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              delay={0.1}
              threshold={0.1}
              className="lg:col-span-7 relative"
            >
              {/* Floating Badge */}
              <div
                className="absolute -top-3.5 right-6 z-20 hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-sky-200 text-[#0284C7] text-[11px] font-bold shadow-md"
              >
                <Sparkles size={12} className="text-[#0284C7]" />
                <span>AI Enhancement Active</span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden text-left">
                {/* Editor Header Bar */}
                <div className="bg-slate-50/90 border-b border-slate-200/90 px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5 mr-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <span className="text-xs font-bold text-slate-800">Get Hired</span>
                    <span className="text-[11px] text-slate-400 font-medium">| Resume Assistant Studio</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded text-[11px] font-medium bg-white border border-slate-200 text-slate-700 shadow-2xs">
                      Import
                    </span>
                    <span className="px-2.5 py-1 rounded text-[11px] font-medium bg-white border border-slate-200 text-slate-700 shadow-2xs">
                      Download
                    </span>
                    <span className="px-3 py-1 rounded text-[11px] font-bold bg-[#0284C7] text-white shadow-2xs">
                      Save
                    </span>
                  </div>
                </div>

                {/* Target Role Selector Banner */}
                <div className="px-4 py-2.5 bg-slate-50/60 border-b border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-700 font-semibold truncate">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Target: Lead Data Scientist — Generative AI</span>
                    <span className="text-slate-400 font-normal">| Enterprise Tier</span>
                  </div>
                  <span className="text-[11px] text-[#0284C7] font-semibold">ATS Match: 94%</span>
                </div>

                {/* Split Workspace: Chat Panel & Resume Preview */}
                <div className="grid grid-cols-1 md:grid-cols-12 min-h-[420px] bg-white">
                  {/* Left Half: AI Chat & Recommendation Assistant (7 cols) */}
                  <div className="md:col-span-7 p-4 border-r border-slate-100 flex flex-col justify-between space-y-3 bg-[#FAFBFD]">
                    <div className="space-y-3">
                      {/* Assistant Sub-Header */}
                      <div className="flex items-center justify-between text-[11px] text-slate-400 pb-2 border-b border-slate-100">
                        <span className="font-semibold text-slate-600">AI Optimization Thread</span>
                        <span className="hover:text-slate-600 cursor-pointer">Clear History</span>
                      </div>

                      {/* User Chat Bubble */}
                      <div className="flex justify-end">
                        <div className="bg-[#0284C7] text-white text-xs px-3.5 py-2 rounded-2xl rounded-tr-xs font-medium max-w-[90%] shadow-xs">
                          Improve my work experience to fit the role better
                        </div>
                      </div>

                      {/* AI Response Narrative */}
                      <div className="text-[12px] text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-100 space-y-2.5">
                        <p>
                          I'll rewrite your experience to highlight scalable ML architecture and business metrics for the <span className="font-semibold text-slate-800">Lead Data Scientist</span> role:
                        </p>

                        {/* Diff Enhancement Card */}
                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 p-2.5 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between pb-1 border-b border-emerald-200/50">
                            <span className="font-bold text-emerald-950">Founder & Lead Solutions Architect</span>
                            <span className="text-[10px] text-emerald-800">Hightide Digital</span>
                          </div>
                          <ul className="space-y-1 text-emerald-900 leading-normal">
                            <li>• Pioneered generative AI-driven pipelines, improving user engagement by 40% with automated personalization.</li>
                            <li>• Led cross-functional research deploying deep learning models with state-of-the-art predictive accuracy.</li>
                            <li>• Built resilient cloud infrastructure achieving 99.9% uptime under high concurrency.</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Chat Prompt Input Bar */}
                    <div className="pt-2">
                      <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs">
                        <input
                          type="text"
                          readOnly
                          value="Ask me anything about your resume..."
                          className="flex-1 text-xs text-slate-400 bg-transparent px-2.5 focus:outline-none"
                        />
                        <button
                          onClick={() => navigateTo('upload')}
                          className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Half: Live Document Rendering Preview (5 cols) */}
                  <div className="hidden md:block md:col-span-5 p-4 bg-white text-[10px] space-y-3 font-sans select-none overflow-hidden border-l border-slate-50">
                    {/* Resume Header */}
                    <div className="border-b border-slate-200 pb-2">
                      <h4 className="font-black text-sm text-slate-900 tracking-tight">Alex O.</h4>
                      <p className="text-[9px] text-slate-500">Vancouver • alex@gmail.com • linkedin.com/in/alex</p>
                    </div>

                    {/* Skills Block */}
                    <div className="space-y-1">
                      <span className="font-bold uppercase tracking-wider text-[9px] text-[#0284C7] block">Skills</span>
                      <p className="text-slate-600 leading-tight">Python, SQL, TypeScript, PyTorch, Docker, Kubernetes</p>
                    </div>

                    {/* Experience Block */}
                    <div className="space-y-1.5">
                      <span className="font-bold uppercase tracking-wider text-[9px] text-[#0284C7] block">Experience</span>
                      <div className="space-y-1 text-slate-700">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>Lead Solutions Architect</span>
                          <span className="text-[9px] text-slate-400">2024–Pres</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded" />
                        <div className="h-1.5 w-11/12 bg-slate-100 rounded" />
                        <div className="h-1.5 w-4/5 bg-slate-100 rounded" />
                      </div>

                      <div className="space-y-1 text-slate-700 pt-1">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>Full-stack Engineer</span>
                          <span className="text-[9px] text-slate-400">2022–2024</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded" />
                        <div className="h-1.5 w-5/6 bg-slate-100 rounded" />
                      </div>
                    </div>

                    {/* Projects Block */}
                    <div className="space-y-1 pt-1">
                      <span className="font-bold uppercase tracking-wider text-[9px] text-[#0284C7] block">Projects</span>
                      <p className="font-semibold text-slate-800">Credit Risk Predictive Pipeline</p>
                      <div className="h-1.5 w-10/12 bg-slate-100 rounded" />
                    </div>
                  </div>
                </div>
              </div>
            </AnimatedContent>
          </div>
        </div>
      </section>

      {/* Section 4: Call to Action & Social Proof */}
      <section
        id="resources"
        className="py-24 bg-gradient-to-b from-[#FAFBFD] via-white to-[#FAFBFD] scroll-mt-20 relative overflow-hidden border-t border-slate-200/80"
      >
        {/* Ambient background glow */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[350px] bg-sky-100/40 rounded-full blur-3xl pointer-events-none -z-10"
        />

        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Top Banner: Social Proof / Companies */}
          <AnimatedContent
            distance={50}
            direction="vertical"
            duration={0.8}
            ease="power3.out"
            threshold={0.1}
            className="text-center space-y-6"
          >
            <p className="text-xs sm:text-sm font-medium text-slate-500 tracking-wide">
              Trusted by professionals from companies like
            </p>

            <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-12 lg:gap-16 opacity-85 hover:opacity-100 transition-opacity">
              {/* Google */}
              <div className="flex items-center gap-1.5 text-lg font-bold tracking-tight text-slate-700">
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Google</span>
              </div>

              {/* Microsoft */}
              <div className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-700">
                <div className="grid grid-cols-2 gap-0.5 w-4 h-4">
                  <div className="bg-[#F25022] w-1.5 h-1.5" />
                  <div className="bg-[#7FBA00] w-1.5 h-1.5" />
                  <div className="bg-[#00A4EF] w-1.5 h-1.5" />
                  <div className="bg-[#FFB900] w-1.5 h-1.5" />
                </div>
                <span>Microsoft</span>
              </div>

              {/* Amazon */}
              <div className="flex items-center text-lg font-bold tracking-tight text-slate-800">
                <span className="relative">
                  amazon
                  <svg className="absolute -bottom-1 left-0 w-full h-2 text-[#FF9900]" viewBox="0 0 50 12" fill="none">
                    <path d="M2 3C14 10 36 10 48 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <path d="M44 4L48 3L45 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </div>

              {/* Meta */}
              <div className="flex items-center gap-1.5 text-lg font-bold tracking-tight text-[#0081FB]">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M16.96 4C14.71 4 12.7 5.25 12 6.64C11.3 5.25 9.29 4 7.04 4C3.15 4 0 7.22 0 11.2C0 16.36 5.86 20 12 20C18.14 20 24 16.36 24 11.2C24 7.22 20.85 4 16.96 4ZM12 17.5C7.2 17.5 2.5 14.36 2.5 11.2C2.5 8.58 4.54 6.5 7.04 6.5C8.98 6.5 10.63 7.85 11.26 9.68H12.74C13.37 7.85 15.02 6.5 16.96 6.5C19.46 6.5 21.5 8.58 21.5 11.2C21.5 14.36 16.8 17.5 12 17.5Z" />
                </svg>
                <span className="text-slate-800">Meta</span>
              </div>

              {/* Netflix */}
              <div className="flex items-center text-lg font-black tracking-wider text-[#E50914]">
                NETFLIX
              </div>
            </div>
          </AnimatedContent>

          {/* Central Call-to-Action Card */}
          <AnimatedContent
            distance={80}
            direction="vertical"
            duration={0.8}
            ease="power3.out"
            delay={0.1}
            threshold={0.1}
            className="max-w-3xl mx-auto"
          >
            <div className="rounded-3xl border border-slate-200/90 bg-white p-8 sm:p-12 shadow-xl text-center space-y-6 relative overflow-hidden">
              {/* Subtle accent glow inside card */}
              <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-40 bg-sky-100/50 rounded-full blur-2xl pointer-events-none" />

              <div className="space-y-3 relative z-10">
                <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight">
                  Ready to land your <span className="text-[#0284C7]">dream job?</span>
                </h3>
                <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto font-normal">
                  Join 50,000+ professionals who are getting more interviews with Get Hired
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2 relative z-10">
                <button
                  onClick={() => navigateTo('upload')}
                  className="w-full sm:w-auto px-7 py-3.5 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white text-sm font-bold rounded-xl shadow-md shadow-sky-500/25 transition-all cursor-pointer"
                >
                  Create Your Free Resume
                </button>
                <button
                  onClick={() => navigateTo('upload')}
                  className="w-full sm:w-auto px-7 py-3.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer"
                >
                  Upload Existing Resume
                </button>
              </div>

              {/* Trust Badge / Guarantee */}
              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-1 relative z-10">
                <div className="w-4 h-4 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Check size={11} strokeWidth={3} />
                </div>
                <span>No credit card required • 100% free</span>
              </div>
            </div>
          </AnimatedContent>
        </div>
      </section>

      {/* Section 5: Plans */}
      <section
        id="plans"
        className="py-20 bg-white border-t border-slate-200 scroll-mt-20 relative overflow-hidden"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <AnimatedContent
            distance={50}
            direction="vertical"
            duration={0.8}
            ease="power3.out"
            threshold={0.1}
            className="text-center max-w-2xl mx-auto space-y-3"
          >
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-sky-50 text-[#0284C7]">
              Flexible & Transparent
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Simple, transparent pricing
            </h2>
            <p className="text-sm text-slate-600">
              No hidden fees. Free tier with essential tools for every job seeker.
            </p>
          </AnimatedContent>

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch pt-2">
            {/* Free Starter Plan (Card 1) */}
            <AnimatedContent
              distance={70}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              threshold={0.1}
              className="flex flex-col h-full"
            >
              <div className="p-7 rounded-2xl bg-[#FAFBFD] border border-slate-200 space-y-6 flex flex-col justify-between hover:shadow-lg transition-shadow h-full">
              <div className="space-y-4">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Starter</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-slate-900">$0</span>
                  <span className="text-xs text-slate-500 font-medium">/ forever</span>
                </div>
                <p className="text-xs text-slate-600">
                  Ideal for students creating their very first industry resume.
                </p>
                <ul className="space-y-2.5 pt-4 border-t border-slate-200 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Up to 2 Base Master Resumes</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>3 ATS-Optimized Clean Templates</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Basic AI Bullet Polish</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Standard Vector PDF Export</span>
                  </li>
                </ul>
              </div>
              <button
                onClick={() => navigateTo('signup')}
                className="w-full py-3 rounded-xl border border-slate-300 font-bold text-xs text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Get Started Free
              </button>
              </div>
            </AnimatedContent>

            {/* Pro Candidate (Highlighted Card 2) */}
            <AnimatedContent
              distance={70}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              delay={0.1}
              threshold={0.1}
              className="flex flex-col h-full"
            >
              <div className="p-7 rounded-2xl bg-white border-2 border-[#0284C7] shadow-xl space-y-6 flex flex-col justify-between relative hover:shadow-2xl transition-shadow h-full">
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] font-bold bg-[#0284C7] text-white uppercase tracking-wider shadow-sm">
                Most Popular for Job Seekers
              </div>
              <div className="space-y-4">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">Pro Candidate</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-slate-900">$12</span>
                  <span className="text-xs text-slate-500 font-medium">/ month</span>
                </div>
                <p className="text-xs text-slate-600">
                  Comprehensive AI enhancements and job application matching.
                </p>
                <ul className="space-y-2.5 pt-4 border-t border-slate-100 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Unlimited AI Resume Variations</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>AI Bullet Point Rewriter & Quantifier</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Target Job Description Keyword Scanner</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Priority Technical Role Recommendations</span>
                  </li>
                </ul>
              </div>
              <button
                onClick={() => navigateTo('signup')}
                className="w-full py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white font-bold text-xs shadow-md shadow-sky-500/20 transition-all cursor-pointer"
              >
                Start Pro Experience
              </button>
              </div>
            </AnimatedContent>

            {/* Campus / University (Card 3) */}
            <AnimatedContent
              distance={70}
              direction="vertical"
              duration={0.8}
              ease="power3.out"
              delay={0.2}
              threshold={0.1}
              className="flex flex-col h-full"
            >
              <div className="p-7 rounded-2xl bg-[#FAFBFD] border border-slate-200 space-y-6 flex flex-col justify-between hover:shadow-lg transition-shadow h-full">
              <div className="space-y-4">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">College / University</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-slate-900">Custom</span>
                </div>
                <p className="text-xs text-slate-600">
                  For university placement cells, department heads, and campus drives.
                </p>
                <ul className="space-y-2.5 pt-4 border-t border-slate-200 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Institutional Student Batch Licensing</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Placement Cell Admin Console</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Bulk Recruiter Resume Book Export</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-[#0284C7]" />
                    <span>Dedicated Campus Onboarding Manager</span>
                  </li>
                </ul>
              </div>
              <button
                onClick={() => navigateTo('admin')}
                className="w-full py-3 rounded-xl border border-slate-300 font-bold text-xs text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Contact Campus Sales
              </button>
              </div>
            </AnimatedContent>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-14 bg-slate-900 text-white relative z-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 pb-8 border-b border-slate-800">
            {/* Logo */}
            <div>
              <BrandLogo size="md" variant="light" withBadge />
              <span className="text-xs text-slate-400 block mt-2">
                Intelligent Resume Architecture & Campus Placements
              </span>
            </div>

            {/* Quick links */}
            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300 font-medium">
              <a href="#platform" className="hover:text-white transition-colors">Platform</a>
              <a href="#students" className="hover:text-white transition-colors">Students</a>
              <a href="#colleges" className="hover:text-white transition-colors">Colleges</a>
              <a href="#resources" className="hover:text-white transition-colors">Resources</a>
              <a href="#plans" className="hover:text-white transition-colors">Plans</a>
              <button
                onClick={() => navigateTo('signin')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Sign in
              </button>
              <button
                onClick={() => navigateTo('signup')}
                className="px-3.5 py-1.5 rounded-lg bg-[#0284C7] text-white font-semibold hover:bg-[#0369A1] active:bg-[#075985] transition-colors cursor-pointer"
              >
                Create Account
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <div>
              © 2026 Get Hired Inc. All rights reserved. Built for students, universities & campus recruiters.
            </div>
            <div className="flex items-center gap-6">
              <span className="hover:text-slate-400 cursor-pointer">Privacy Policy</span>
              <span className="hover:text-slate-400 cursor-pointer">Terms of Service</span>
              <span className="hover:text-slate-400 cursor-pointer">Security</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
