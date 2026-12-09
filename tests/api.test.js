const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'test-jwt-secret-key';

jest.mock('../src/models/User');
jest.mock('../src/models/Task');
jest.mock('../src/utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: jest.fn().mockResolvedValue({
        text: 'AI summary of task',
      }),
    },
  })),
}));

const User = require('../src/models/User');
const Task = require('../src/models/Task');
const authRoutes = require('../src/routes/authRoutes');
const taskRoutes = require('../src/routes/taskRoutes');
const userRoutes = require('../src/routes/userRoutes');
const aiRoutes = require('../src/routes/aiRoutes');
const errorHandler = require('../src/middleware/errorHandler');

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/ai', aiRoutes);
  app.use(errorHandler);
  return app;
}

describe('Pulseworks AI API Tests', () => {
  let app;
  const mockUserId = '507f1f77bcf86cd799439011';
  let validToken;

  beforeAll(() => {
    app = createTestApp();
    validToken = jwt.sign({ id: mockUserId }, process.env.JWT_SECRET, { expiresIn: '1d' });
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // 1. Register API Tests
  describe('POST /api/auth/register', () => {
    it('should register a new user with valid data (201)', async () => {
      User.findOne.mockResolvedValue(null);
      User.countDocuments.mockResolvedValue(0);
      User.create.mockResolvedValue({
        _id: mockUserId,
        name: 'Alice Tester',
        email: 'alice@example.com',
        role: 'Admin',
        isActive: true,
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Tester',
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.user).toMatchObject({
        name: 'Alice Tester',
        email: 'alice@example.com',
        role: 'Admin',
      });
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should return 409 when email is already registered', async () => {
      User.findOne.mockResolvedValue({ _id: mockUserId, email: 'alice@example.com' });

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Tester',
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.message).toBe('Email already registered');
    });

    it('should return 400 for invalid registration payload', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'A',
          email: 'not-an-email',
          password: '123',
        });

      expect(res.statusCode).toBe(400);
    });
  });

  // 2. Login API Tests
  describe('POST /api/auth/login', () => {
    it('should login successfully with valid credentials (200)', async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);
      User.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: mockUserId,
          name: 'Alice Tester',
          email: 'alice@example.com',
          password: hashedPassword,
          role: 'Admin',
          isActive: true,
        }),
      });

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.user).toMatchObject({
        email: 'alice@example.com',
        role: 'Admin',
      });
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should return 401 for wrong password', async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);
      User.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: mockUserId,
          email: 'alice@example.com',
          password: hashedPassword,
          isActive: true,
        }),
      });

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'wrongpassword',
        });

      expect(res.statusCode).toBe(401);
      expect(res.body.message).toBe('Invalid email or password');
    });

    it('should return 400 for invalid email format', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'invalid-email',
          password: 'password123',
        });

      expect(res.statusCode).toBe(400);
    });
  });

  // 3. Dashboard APIs (Tasks & Team Users)
  describe('Dashboard APIs (GET /api/tasks & GET /api/users)', () => {
    it('should return dashboard tasks for an authenticated user (200)', async () => {
      User.findById.mockResolvedValue({
        _id: mockUserId,
        name: 'Alice Tester',
        role: 'Admin',
        isActive: true,
      });

      const mockTasks = [
        { _id: 'task1', title: 'Setup CI/CD', status: 'Completed', priority: 'High' },
        { _id: 'task2', title: 'Write API tests', status: 'In Progress', priority: 'Medium' },
      ];

      Task.find.mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            sort: jest.fn().mockResolvedValue(mockTasks),
          }),
        }),
      });

      const res = await request(app)
        .get('/api/tasks')
        .set('Cookie', [`token=${validToken}`]);

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.tasks)).toBe(true);
      expect(res.body.tasks).toHaveLength(2);
    });

    it('should return 401 when accessing dashboard tasks without auth cookie', async () => {
      const res = await request(app).get('/api/tasks');
      expect(res.statusCode).toBe(401);
      expect(res.body.message).toBe('Authentication required');
    });

    it('should return 401 when accessing dashboard users with an invalid token', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Cookie', ['token=invalid.jwt.token']);

      expect(res.statusCode).toBe(401);
      expect(res.body.message).toBe('Invalid or expired token');
    });
  });

  // 4. Analytics APIs (Filtered Task Metrics & AI Summarize)
  describe('Analytics APIs (GET /api/tasks?status=... & POST /api/ai/summarize/:taskId)', () => {
    it('should return filtered tasks for analytics breakdown (200)', async () => {
      User.findById.mockResolvedValue({
        _id: mockUserId,
        name: 'Alice Tester',
        role: 'Admin',
        isActive: true,
      });

      const completedTasks = [
        { _id: 'task1', title: 'Setup CI/CD', status: 'Completed', priority: 'High' },
      ];

      Task.find.mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            sort: jest.fn().mockResolvedValue(completedTasks),
          }),
        }),
      });

      const res = await request(app)
        .get('/api/tasks?status=Completed&priority=High')
        .set('Cookie', [`token=${validToken}`]);

      expect(res.statusCode).toBe(200);
      expect(res.body.tasks).toHaveLength(1);
      expect(res.body.tasks[0].status).toBe('Completed');
    });

    it('should return 404 when summarizing a non-existent task', async () => {
      User.findById.mockResolvedValue({
        _id: mockUserId,
        name: 'Alice Tester',
        role: 'Admin',
        isActive: true,
      });
      Task.findById.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/ai/summarize/nonexistent-id')
        .set('Cookie', [`token=${validToken}`]);

      expect(res.statusCode).toBe(404);
    });

    it('should return 401 when calling AI analytics summarize without auth', async () => {
      const res = await request(app).post('/api/ai/summarize/task1');
      expect(res.statusCode).toBe(401);
    });
  });
});
