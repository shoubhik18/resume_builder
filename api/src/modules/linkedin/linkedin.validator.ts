import { Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';

export const scrapeProfileSchema = z.object({
  body: z.object({
    profileUrl: z
      .string()
      .trim()
      .min(1, 'Please provide a valid LinkedIn profile URL.')
      .refine(
        (url) => {
          try {
            const parsed = new URL(url);
            const host = parsed.hostname.toLowerCase();
            return (
              (host === 'linkedin.com' || host === 'www.linkedin.com' || host.endsWith('.linkedin.com')) &&
              parsed.pathname.includes('/in/')
            );
          } catch {
            return false;
          }
        },
        {
          message: 'Invalid LinkedIn URL. Must be in the format: https://www.linkedin.com/in/<username>',
        }
      ),
    targetJobRole: z.string().optional(),
    careerLevel: z.string().optional(),
    scoringProfile: z.string().optional(),
    resumeId: z.string().uuid().optional(),
  }),
});

export const scoreProfileSchema = z.object({
  body: z.object({
    linkedinProfileId: z.number().optional(),
    targetJobRole: z.string().default('Full Stack Developer'),
    careerLevel: z.string().default('Mid-Level'),
    scoringProfile: z.string().default('general'),
    resumeId: z.string().optional(),
  }),
});

export const validateScrapeProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = await scrapeProfileSchema.parseAsync({
      body: req.body,
    });
    if (parsed.body) req.body = parsed.body;
    return next();
  } catch (error) {
    if (error instanceof ZodError) {
      const message = error.issues[0]?.message || 'Validation error';
      return res.status(400).json({ success: false, error: message });
    }
    return res.status(400).json({ success: false, error: 'Invalid profile data' });
  }
};
