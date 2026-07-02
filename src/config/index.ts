import dotenv from 'dotenv';
dotenv.config();

export const config = {
  grpcPort: process.env.GRPC_PORT || '50055',
  nodeEnv:  process.env.NODE_ENV  || 'development',

  db: {
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME     || 'celo_platform',
    user:     process.env.DB_USER     || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
  },

  services: {
    notification: process.env.NOTIFICATION_SERVICE_ADDR || 'localhost:50057',
  },

  // reminder schedule in days after invoice is sent
  reminderDays: [3, 7, 14],
};
