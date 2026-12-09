const express = require('express');
const router = express.Router();

const students = [];

router.get('/', (req, res) => {
  res.json(students);
});

router.post('/', (req, res) => {
  const student = req.body;

  if (typeof student !== 'object' || student === null || Array.isArray(student)) {
    return res.status(400).json({ error: 'Student must be a JSON object.' });
  }

  students.push(student);
  return res.status(201).json(student);
});

module.exports = router;
