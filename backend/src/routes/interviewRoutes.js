const express = require('express');
const router = express.Router();
const interviewController = require('../controllers/interviewController');
const { authenticateToken, isStudent } = require('../middleware/authMiddleware');

router.use(authenticateToken, isStudent);

router.get('/dashboard', interviewController.getDashboard);
router.get('/questions', interviewController.getQuestions);
router.post('/questions/:questionId/practice', interviewController.practiceQuestion);
router.post('/explain-word', interviewController.explainWord);

router.post('/start', interviewController.startInterview);
router.get('/sessions/:id', interviewController.getSessionState);
router.post('/:id/hint', interviewController.requestHint);
router.post('/:id/answer', interviewController.submitAnswer);
router.post('/:id/evaluate', interviewController.evaluateTurn);
router.post('/:id/complete', interviewController.completeInterview);

router.get('/history', interviewController.getHistory);
router.get('/:id/report', interviewController.getReport);

module.exports = router;
