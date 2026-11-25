import { Worker, Job } from 'bullmq';
import { QueueNames } from '../queue.registry';
import { redisConnectionConfig } from '../../config/redis.config';
import { MailerService } from '../../services/email/mailer.service';
import { EmailJobData } from '../producers/email.producer';

export function createEmailWorker(): Worker<EmailJobData> {
  const worker = new Worker<EmailJobData>(
    QueueNames.EMAIL,
    async (job: Job<EmailJobData>) => {
      const { to, subject, html, text } = job.data;
      const result = await MailerService.sendEmail({ to, subject, html, text });
      return result;
    },
    {
      connection: redisConnectionConfig as any,
      concurrency: 5
    }
  );

  worker.on('completed', (job: Job) => {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[BullMQ:EmailWorker] Job ${job.id} completed for ${job.data.to}`);
    }
  });

  worker.on('failed', (job: Job | undefined, err: Error) => {
    console.error(`[BullMQ:EmailWorker] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
