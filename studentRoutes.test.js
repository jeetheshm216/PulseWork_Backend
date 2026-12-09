const express = require('express');
const request = require('supertest');
const router = require('./studentRoutes');

const app = express();
app.use(express.json());
app.use('/students', router);

test('GET /students returns the student collection', async () => {
  const response = await request(app).get('/students').expect(200);

  expect(Array.isArray(response.body)).toBe(true);
});

test('POST /students accepts a valid student object', async () => {
  const student = { name: 'Ada Lovelace', age: 20 };

  const createResponse = await request(app)
    .post('/students')
    .send(student)
    .expect(201);

  expect(createResponse.body).toEqual(student);

  const listResponse = await request(app).get('/students').expect(200);
  expect(listResponse.body).toContainEqual(student);
});

test.each([null, []])('POST /students rejects invalid payload %p', async (payload) => {
  const response = await request(app)
    .post('/students')
    .send(payload)
    .expect(400);

  expect(response.body).toEqual({
    error: 'Student must be a JSON object.',
  });
});
