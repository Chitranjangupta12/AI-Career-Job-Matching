const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');

const AI_BASE_URL = env.AI_SERVICE_URL;

class AIService {
  /**
   * Sends uploaded resume file to Python FastAPI service for text extraction & NLP skill parsing
   */
  async parseResumeFile(filePath, originalFilename) {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`Resume file not found on server at: ${filePath}`);
      }

      const form = new FormData();
      form.append('file', fs.createReadStream(filePath), {
        filename: originalFilename || path.basename(filePath),
      });

      const response = await axios.post(`${AI_BASE_URL}/api/ai/parse-resume`, form, {
        headers: {
          ...form.getHeaders(),
        },
        timeout: 30000,
        maxContentLength: 50 * 1024 * 1024,
        maxBodyLength: 50 * 1024 * 1024,
      });

      return response.data;
    } catch (error) {
      const errMsg =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        (error.code === 'ECONNREFUSED'
          ? `Could not connect to Python AI microservice at ${AI_BASE_URL}. Please ensure the AI service is running.`
          : error.message) ||
        'Failed to parse resume via AI service.';
      console.error('AI Service Error (parseResumeFile):', errMsg);
      throw new Error(errMsg);
    }
  }

  /**
   * Parses raw resume text directly
   */
  async parseResumeText(text) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/parse-resume-text`, { text }, {
        timeout: 20000,
      });
      return response.data;
    } catch (error) {
      const errMsg =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        (error.code === 'ECONNREFUSED'
          ? `Could not connect to Python AI microservice at ${AI_BASE_URL}. Please ensure the AI service is running.`
          : error.message) ||
        'Failed to parse resume text.';
      console.error('AI Service Error (parseResumeText):', errMsg);
      throw new Error(errMsg);
    }
  }

  /**
   * Performs 60/20/10/10 job match scoring
   */
  async matchJob(candidateProfile, jobRequirement) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/match-job`, {
        candidate: candidateProfile,
        job: jobRequirement,
      }, {
        timeout: 15000,
      });
      return response.data;
    } catch (error) {
      console.error('AI Service Error (matchJob):', error.response?.data || error.message);
      throw new Error(error.response?.data?.detail || 'Failed to compute job match.');
    }
  }

  /**
   * Gets top 5 career recommendations
   */
  async getCareerRecommendations(candidateProfile, interests = '') {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/career-recommendation`, {
        candidate: candidateProfile,
        interests: interests,
      }, {
        timeout: 15000,
      });
      return response.data;
    } catch (error) {
      console.error('AI Service Error (getCareerRecommendations):', error.response?.data || error.message);
      throw new Error(error.response?.data?.detail || 'Failed to fetch career recommendations.');
    }
  }

  /**
   * Performs categorized skill gap analysis
   */
  async analyzeSkillGap(candidateSkills, targetRoleOrJobTitle, targetSkills = []) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/skill-gap`, {
        candidate_skills: candidateSkills,
        target_role_or_job_title: targetRoleOrJobTitle,
        target_skills: targetSkills,
      }, {
        timeout: 15000,
      });
      return response.data;
    } catch (error) {
      console.error('AI Service Error (analyzeSkillGap):', error.response?.data || error.message);
      throw new Error(error.response?.data?.detail || 'Failed to analyze skill gap.');
    }
  }

  /**
   * Fetches career roles knowledge base
   */
  async getCareerRoles() {
    try {
      const response = await axios.get(`${AI_BASE_URL}/api/ai/career-roles`, {
        timeout: 10000,
      });
      return response.data;
    } catch (error) {
      console.error('AI Service Error (getCareerRoles):', error.response?.data || error.message);
      throw new Error('Failed to retrieve career roles.');
    }
  }

  _buildAIUnavailableError(error, fallbackMsg) {
    const isOffline =
      error.code === 'ECONNREFUSED' ||
      error.code === 'ECONNABORTED' ||
      error.code === 'ENOTFOUND' ||
      error.code === 'ETIMEDOUT';
    const msg = isOffline
      ? `AI microservice at ${AI_BASE_URL} is currently unavailable. Please start the Python AI service to enable AI evaluation.`
      : error.response?.data?.detail || error.message || fallbackMsg;
    const err = new Error(msg);
    err.isAIServiceUnavailable = isOffline;
    return err;
  }

  async getInterviewAIStatus() {
    try {
      const response = await axios.get(`${AI_BASE_URL}/api/ai/interview/status`, { timeout: 6000 });
      return response.data;
    } catch (error) {
      return {
        mode: 'ai_service_unavailable',
        llm_configured: false,
        provider: 'unavailable',
        notice: `Python AI microservice is unreachable at ${AI_BASE_URL}. Curated question bank browsing remains available, but AI mock evaluation requires the AI service.`,
      };
    }
  }

  async generateInterviewPlan(payload) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/interview/generate-plan`, payload, {
        timeout: 25000,
      });
      return response.data;
    } catch (error) {
      throw this._buildAIUnavailableError(error, 'Failed to generate personalized interview plan.');
    }
  }

  async evaluateInterviewAnswer(payload) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/interview/evaluate-answer`, payload, {
        timeout: 25000,
      });
      return response.data;
    } catch (error) {
      throw this._buildAIUnavailableError(error, 'Failed to evaluate interview answer.');
    }
  }

  async generateInterviewReport(payload) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/interview/generate-report`, payload, {
        timeout: 20000,
      });
      return response.data;
    } catch (error) {
      throw this._buildAIUnavailableError(error, 'Failed to generate interview report.');
    }
  }

  async generateInterviewRoadmap(payload) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/interview/roadmap`, payload, {
        timeout: 15000,
      });
      return response.data;
    } catch (error) {
      throw this._buildAIUnavailableError(error, 'Failed to generate interview roadmap.');
    }
  }

  async explainInterviewWord(payload) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/interview/explain-word`, payload, {
        timeout: 15000,
      });
      return response.data;
    } catch (error) {
      throw this._buildAIUnavailableError(error, 'Failed to explain technical term.');
    }
  }

  async getInterviewHint(payload) {
    try {
      const response = await axios.post(`${AI_BASE_URL}/api/ai/interview/hint`, payload, {
        timeout: 15000,
      });
      return response.data;
    } catch (error) {
      throw this._buildAIUnavailableError(error, 'Failed to generate hint.');
    }
  }
}

module.exports = new AIService();
