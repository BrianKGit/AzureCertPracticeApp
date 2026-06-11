// Certification catalog. Domain names and weights follow Microsoft's official
// "skills measured" outlines for each exam (weights use the midpoint of the
// published range). Question banks live in sibling files, keyed by domain index.

import az900 from './az900.js';
import az104 from './az104.js';
import az305 from './az305.js';
import ai900 from './ai900.js';
import ai102 from './ai102.js';
import sc900 from './sc900.js';
import az500 from './az500.js';

export const CERTS = [
  {
    id: 'az-305',
    code: 'AZ-305',
    name: 'Azure Solutions Architect Expert',
    level: 'Expert',
    color: '#7c3aed',
    domains: [
      { name: 'Design identity, governance, and monitoring solutions', weight: 27.5 },
      { name: 'Design data storage solutions', weight: 22.5 },
      { name: 'Design business continuity solutions', weight: 17.5 },
      { name: 'Design infrastructure solutions', weight: 32.5 },
    ],
    questions: az305,
  },
  {
    id: 'ai-102',
    code: 'AI-102',
    name: 'Azure AI Engineer Associate',
    level: 'Associate',
    color: '#0d9488',
    domains: [
      { name: 'Plan and manage an Azure AI solution', weight: 22.5 },
      { name: 'Implement generative AI solutions', weight: 17.5 },
      { name: 'Implement an agentic solution', weight: 7.5 },
      { name: 'Implement computer vision solutions', weight: 12.5 },
      { name: 'Implement natural language processing solutions', weight: 17.5 },
      { name: 'Implement knowledge mining and information extraction', weight: 17.5 },
    ],
    questions: ai102,
  },
  {
    id: 'ai-900',
    code: 'AI-900',
    name: 'Azure AI Fundamentals',
    level: 'Fundamentals',
    color: '#16a34a',
    domains: [
      { name: 'Describe AI workloads and considerations', weight: 17.5 },
      { name: 'Describe principles of machine learning on Azure', weight: 17.5 },
      { name: 'Describe features of computer vision workloads', weight: 17.5 },
      { name: 'Describe features of NLP workloads', weight: 17.5 },
      { name: 'Describe features of generative AI workloads', weight: 22.5 },
    ],
    questions: ai900,
  },
  {
    id: 'az-500',
    code: 'AZ-500',
    name: 'Azure Security Engineer Associate',
    level: 'Associate',
    color: '#dc2626',
    domains: [
      { name: 'Manage identity and access', weight: 27.5 },
      { name: 'Secure networking', weight: 22.5 },
      { name: 'Secure compute, storage, and databases', weight: 22.5 },
      { name: 'Manage security operations', weight: 27.5 },
    ],
    questions: az500,
  },
  {
    id: 'sc-900',
    code: 'SC-900',
    name: 'Security, Compliance & Identity Fundamentals',
    level: 'Fundamentals',
    color: '#ea580c',
    domains: [
      { name: 'Concepts of security, compliance, and identity', weight: 12.5 },
      { name: 'Capabilities of Microsoft Entra', weight: 27.5 },
      { name: 'Capabilities of Microsoft security solutions', weight: 37.5 },
      { name: 'Capabilities of Microsoft compliance solutions', weight: 22.5 },
    ],
    questions: sc900,
  },
  {
    id: 'az-900',
    code: 'AZ-900',
    name: 'Azure Fundamentals',
    level: 'Fundamentals',
    color: '#0078d4',
    domains: [
      { name: 'Describe cloud concepts', weight: 27.5 },
      { name: 'Describe Azure architecture and services', weight: 37.5 },
      { name: 'Describe Azure management and governance', weight: 32.5 },
    ],
    questions: az900,
  },
  {
    id: 'az-104',
    code: 'AZ-104',
    name: 'Azure Administrator Associate',
    level: 'Associate',
    color: '#2563eb',
    domains: [
      { name: 'Manage Azure identities and governance', weight: 22.5 },
      { name: 'Implement and manage storage', weight: 17.5 },
      { name: 'Deploy and manage Azure compute resources', weight: 22.5 },
      { name: 'Implement and manage virtual networking', weight: 17.5 },
      { name: 'Monitor and maintain Azure resources', weight: 12.5 },
    ],
    questions: az104,
  },
];

// Mock-exam settings shared by all certs (mirrors real exam scoring: 1000-point
// scale, 700 to pass).
export const EXAM = { size: 30, minutes: 45, passScore: 700 };

export function getCert(id) {
  return CERTS.find(c => c.id === id);
}
