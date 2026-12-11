import type {
  DatabaseState,
  Employee,
  MatchCandidateResult,
  MatchTier,
  Project,
  SkillCategory,
  SkillGapItem,
  SkillMatchDetail,
} from '../src/types';

function getTier(score: number): MatchTier {
  if (score >= 90) return 'Excellent Match';
  if (score >= 75) return 'Good Match';
  if (score >= 60) return 'Moderate Match';
  return 'Low Match';
}

export function computeProjectMatches(db: DatabaseState, projectId: string): MatchCandidateResult[] {
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return [];

  const requirements = db.projectRequirements.filter((r) => r.projectId === projectId);
  const skillMap = new Map(db.skills.map((s) => [s.id, s]));

  const results: MatchCandidateResult[] = db.employees.map((employee) => {
    const empSkillMap = new Map(employee.skills.map((es) => [es.skillId, es.proficiency]));

    // 1. Skill compatibility (50% weight)
    let skillScore = 80;
    const matchedSkills: SkillMatchDetail[] = [];
    const missingSkills: SkillMatchDetail[] = [];

    if (requirements.length > 0) {
      let weightedSum = 0;
      let totalWeight = 0;

      for (const req of requirements) {
        const skillName = skillMap.get(req.skillId)?.name ?? 'Unknown Skill';
        const empProf = empSkillMap.get(req.skillId) ?? 0;
        const w = Math.max(1, req.weight) * (req.isMandatory ? 1.25 : 1);
        totalWeight += w;

        let ratio = 0;
        if (empProf >= req.minProficiency) {
          // Meets or exceeds requirement (slight bonus up to 105%, capped at 100)
          const excessBonus = Math.min(5, (empProf - req.minProficiency) * 0.25);
          ratio = Math.min(100, 95 + excessBonus);
          matchedSkills.push({
            skillId: req.skillId,
            skillName,
            requiredProficiency: req.minProficiency,
            employeeProficiency: empProf,
            isMandatory: req.isMandatory,
            status: 'Matched',
          });
        } else if (empProf > 0) {
          ratio = Math.max(25, (empProf / Math.max(1, req.minProficiency)) * 88);
          if (empProf >= req.minProficiency * 0.78) {
            matchedSkills.push({
              skillId: req.skillId,
              skillName,
              requiredProficiency: req.minProficiency,
              employeeProficiency: empProf,
              isMandatory: req.isMandatory,
              status: 'Partial',
            });
          } else {
            missingSkills.push({
              skillId: req.skillId,
              skillName,
              requiredProficiency: req.minProficiency,
              employeeProficiency: empProf,
              isMandatory: req.isMandatory,
              status: 'Partial',
            });
          }
        } else {
          ratio = 0;
          missingSkills.push({
            skillId: req.skillId,
            skillName,
            requiredProficiency: req.minProficiency,
            employeeProficiency: 0,
            isMandatory: req.isMandatory,
            status: 'Missing',
          });
        }

        weightedSum += ratio * w;
      }

      skillScore = Math.round(weightedSum / Math.max(1, totalWeight));
    }

    // 2. Experience compatibility (20% weight)
    let experienceScore = 100;
    if (project.requiredExperienceYears > 0) {
      if (employee.experienceYears >= project.requiredExperienceYears) {
        experienceScore = Math.min(
          100,
          90 + Math.min(10, (employee.experienceYears - project.requiredExperienceYears) * 2.5)
        );
      } else {
        experienceScore = Math.round(
          Math.max(20, (employee.experienceYears / project.requiredExperienceYears) * 85)
        );
      }
    }

    // 3. Availability (20% weight)
    const remainingCapacity = Math.max(0, employee.capacityPercent - employee.allocatedPercent);
    let availabilityScore = 0;
    if (employee.availability === 'Available' || remainingCapacity >= 75) {
      availabilityScore = 100;
    } else if (remainingCapacity >= 50) {
      availabilityScore = 82;
    } else if (remainingCapacity >= 25) {
      availabilityScore = 58;
    } else {
      availabilityScore = 12;
    }

    // 4. Additional qualifications (10% weight): certifications + department alignment + prior project track record
    let qualificationScore = 55;
    if (employee.department === project.department) qualificationScore += 20;
    if (employee.certifications.length >= 2) qualificationScore += 15;
    else if (employee.certifications.length === 1) qualificationScore += 8;
    if (employee.previousProjects.length >= 2) qualificationScore += 10;
    qualificationScore = Math.min(100, qualificationScore);

    const overallScore = Math.round(
      skillScore * 0.5 +
        experienceScore * 0.2 +
        availabilityScore * 0.2 +
        qualificationScore * 0.1
    );

    const alreadyAllocatedToProject = db.allocations.some(
      (a) =>
        a.projectId === projectId &&
        a.employeeId === employee.id &&
        a.status !== 'Completed'
    );

    const tier = getTier(overallScore);

    const aiSummary = buildDeterministicMatchSummary(
      employee,
      project,
      overallScore,
      matchedSkills.length,
      missingSkills.length,
      remainingCapacity
    );

    return {
      employee,
      overallScore,
      tier,
      breakdown: {
        skillScore: Math.round(skillScore),
        experienceScore: Math.round(experienceScore),
        availabilityScore: Math.round(availabilityScore),
        qualificationScore: Math.round(qualificationScore),
      },
      matchedSkills,
      missingSkills,
      remainingCapacity,
      alreadyAllocatedToProject,
      aiSummary,
    };
  });

  return results.sort((a, b) => b.overallScore - a.overallScore);
}

function buildDeterministicMatchSummary(
  employee: Employee,
  project: Project,
  score: number,
  matchedCount: number,
  missingCount: number,
  remainingCapacity: number
): string {
  const capText =
    remainingCapacity >= 50
      ? `${remainingCapacity}% capacity ready`
      : remainingCapacity > 0
      ? `limited ${remainingCapacity}% capacity`
      : 'currently at full capacity';

  if (score >= 90) {
    return `${employee.fullName} aligns strongly with ${project.name} (${matchedCount} core skills verified, ${employee.experienceYears} yrs experience, ${capText}).`;
  }
  if (score >= 75) {
    return `Strong fit with ${matchedCount} matched skills and ${capText}; ${missingCount > 0 ? `${missingCount} secondary gap(s) easily bridged.` : 'ready for immediate onboarding.'}`;
  }
  if (score >= 60) {
    return `Moderate compatibility (${matchedCount} matched, ${missingCount} gap(s)); consider pairing with a senior lead or targeted upskilling.`;
  }
  return `Low current alignment (${missingCount} key skill gaps or ${capText}); better suited after upskilling or freeing allocation.`;
}

const TRAINING_RECOMMENDATIONS: Record<string, string> = {
  'Artificial Intelligence': 'Enroll cohort in Applied LLM & RAG Architecture Bootcamp + internal shadow sprints.',
  'Cloud Computing': 'Schedule AWS Solutions & Kubernetes Production Lab with Cloud & DevOps mentors.',
  'Frontend Development': 'Run React 19 Performance & Design Token Accessibility workshop.',
  'Backend Development': 'Pair mid-level engineers on Node.js distributed services & API gateway design.',
  'Database Management': 'Conduct MongoDB aggregation & PostgreSQL query optimization clinic.',
  'UI/UX Design': 'Host interactive Figma component systems & usability research studio.',
  'Data Science': 'Launch applied statistical modeling & BI pipeline certification track.',
  'Programming Languages': 'Establish weekly TypeScript & Python code-review mentoring circles.',
  Communication: 'Facilitate executive storytelling & cross-functional stakeholder alignment sessions.',
  Leadership: 'Assign emerging seniors to Technical Lead shadowing & agile delivery workshops.',
  'Problem Solving': 'Run incident post-mortem & systems architecture trade-off drills.',
};

const CATEGORY_CERTIFICATIONS: Record<string, string[]> = {
  'Artificial Intelligence': ['DeepLearning.AI Generative AI Lead', 'Google Cloud ML Engineer', 'AWS Machine Learning Specialty'],
  'Cloud Computing': ['AWS Solutions Architect Professional', 'CKA Kubernetes Administrator', 'HashiCorp Terraform Associate'],
  'Frontend Development': ['Meta Front-End Developer', 'Web Accessibility Specialist (WAS)'],
  'Backend Development': ['Node.js Services Developer', 'Go Systems Developer'],
  'Database Management': ['MongoDB Enterprise Architect', 'PostgreSQL Performance Tuning'],
  'UI/UX Design': ['Nielsen Norman UX Master', 'Figma Design Systems Specialist'],
  'Data Science': ['TensorFlow Developer', 'Databricks Data Engineer', 'Snowflake SnowPro Core'],
  'Programming Languages': ['TypeScript Fundamentals', 'AWS Certified Developer'],
  Communication: ['Pragmatic Institute PMC-III'],
  Leadership: ['PMP Project Management Professional', 'SAFe Agilist', 'Certified Scrum Product Owner'],
  'Problem Solving': ['CISSP Security Practitioner', 'ISTQB Certified Tester'],
};

interface CertBenchmark {
  id: string;
  certificationName: string;
  category: SkillCategory;
  targetHoldersCount: number;
  recommendedTrainingTrack: string;
  estimatedWeeks: number;
}

const CERTIFICATION_BENCHMARKS: CertBenchmark[] = [
  {
    id: 'cert-genai',
    certificationName: 'DeepLearning.AI Generative AI Lead',
    category: 'Artificial Intelligence',
    targetHoldersCount: 3,
    recommendedTrainingTrack: 'Applied LLM Architecture, RAG Evaluation & Guardrails Cohort (4-week lab)',
    estimatedWeeks: 4,
  },
  {
    id: 'cert-gcp-ml',
    certificationName: 'Google Cloud ML Engineer',
    category: 'Artificial Intelligence',
    targetHoldersCount: 2,
    recommendedTrainingTrack: 'Production ML Pipelines & Feature Store Certification Prep',
    estimatedWeeks: 6,
  },
  {
    id: 'cert-aws-sa',
    certificationName: 'AWS Solutions Architect Professional',
    category: 'Cloud Computing',
    targetHoldersCount: 3,
    recommendedTrainingTrack: 'Multi-Region Cloud Resilience & Zero-Trust VPC Workshop',
    estimatedWeeks: 6,
  },
  {
    id: 'cert-cka',
    certificationName: 'CKA Kubernetes Administrator',
    category: 'Cloud Computing',
    targetHoldersCount: 3,
    recommendedTrainingTrack: 'Hands-on Kubernetes Operations, GitOps & Cluster Failover Lab',
    estimatedWeeks: 5,
  },
  {
    id: 'cert-was',
    certificationName: 'Web Accessibility Specialist (WAS)',
    category: 'Frontend Development',
    targetHoldersCount: 3,
    recommendedTrainingTrack: 'WCAG AA Design Systems & ARIA Interactive Pattern Bootcamp',
    estimatedWeeks: 3,
  },
  {
    id: 'cert-mongo',
    certificationName: 'MongoDB Enterprise Architect',
    category: 'Database Management',
    targetHoldersCount: 2,
    recommendedTrainingTrack: 'Distributed Document Modeling, Sharding & Aggregation Optimization',
    estimatedWeeks: 4,
  },
  {
    id: 'cert-nng',
    certificationName: 'Nielsen Norman UX Master',
    category: 'UI/UX Design',
    targetHoldersCount: 2,
    recommendedTrainingTrack: 'Enterprise Information Architecture & Moderated Usability Studio',
    estimatedWeeks: 5,
  },
  {
    id: 'cert-cissp',
    certificationName: 'CISSP Security Practitioner',
    category: 'Problem Solving',
    targetHoldersCount: 2,
    recommendedTrainingTrack: 'SOC2 Compliance, Threat Modeling & Secure API Governance',
    estimatedWeeks: 6,
  },
  {
    id: 'cert-pmp',
    certificationName: 'PMP Project Management Professional',
    category: 'Leadership',
    targetHoldersCount: 2,
    recommendedTrainingTrack: 'Enterprise Delivery Forecasting & Risk Mitigation Track',
    estimatedWeeks: 5,
  },
];

export function computeSkillGaps(db: DatabaseState): SkillGapItem[] {
  const activeOrPlanningProjects = db.projects.filter(
    (p) => p.status === 'Active' || p.status === 'Planning'
  );
  const activeProjectIds = new Set(activeOrPlanningProjects.map((p) => p.id));
  const projectMap = new Map(activeOrPlanningProjects.map((p) => [p.id, p]));

  const reqsBySkill = new Map<string, { minProficiency: number; projectName: string }[]>();
  for (const req of db.projectRequirements) {
    if (!activeProjectIds.has(req.projectId)) continue;
    const arr = reqsBySkill.get(req.skillId) ?? [];
    arr.push({
      minProficiency: req.minProficiency,
      projectName: projectMap.get(req.projectId)?.name ?? req.projectId,
    });
    reqsBySkill.set(req.skillId, arr);
  }

  const departments = Array.from(new Set(db.employees.map((e) => e.department)));

  const items: SkillGapItem[] = db.skills.map((skill) => {
    const reqList = reqsBySkill.get(skill.id) ?? [];
    const requiredAvg =
      reqList.length > 0
        ? Math.round(reqList.reduce((a, b) => a + b.minProficiency, 0) / reqList.length)
        : skill.targetProficiency;

    const holders = db.employees
      .map((emp) => ({
        emp,
        prof: emp.skills.find((s) => s.skillId === skill.id)?.proficiency ?? 0,
      }))
      .filter((x) => x.prof > 0);

    const availableAvg =
      holders.length > 0
        ? Math.round(holders.reduce((a, b) => a + b.prof, 0) / holders.length)
        : 0;

    const employeesMeetingTarget = holders.filter((h) => h.prof >= requiredAvg).length;
    const totalEmployeesNeeded = Math.max(2, reqList.length * 2);

    const shortageDepartments = departments.filter((dept) => {
      const deptEmps = db.employees.filter((e) => e.department === dept);
      const deptMeeting = deptEmps.filter(
        (e) => (e.skills.find((s) => s.skillId === skill.id)?.proficiency ?? 0) >= requiredAvg
      ).length;
      return deptEmps.length > 0 && deptMeeting === 0;
    });

    const employeesNeedingTraining = db.employees
      .map((emp) => {
        const prof = emp.skills.find((s) => s.skillId === skill.id)?.proficiency ?? 0;
        return {
          employeeId: emp.id,
          fullName: emp.fullName,
          avatar: emp.avatar,
          department: emp.department,
          currentProficiency: prof,
          targetProficiency: requiredAvg,
        };
      })
      .filter((e) => e.currentProficiency > 0 && e.currentProficiency < requiredAvg)
      .sort((a, b) => a.currentProficiency - b.currentProficiency)
      .slice(0, 5);

    const gap = Math.max(0, requiredAvg - availableAvg);
    const affectedProjects = Array.from(new Set(reqList.map((r) => r.projectName)));

    return {
      skillId: skill.id,
      skillName: skill.name,
      category: skill.category,
      type: skill.type,
      requiredAvg,
      availableAvg,
      gap,
      employeesMeetingTarget,
      totalEmployeesNeeded,
      shortageDepartments: shortageDepartments.slice(0, 3),
      affectedProjects,
      recommendedCertifications: CATEGORY_CERTIFICATIONS[skill.category] ?? [],
      recommendedTraining:
        TRAINING_RECOMMENDATIONS[skill.category] ??
        `Targeted upskilling workshop for ${skill.name}.`,
      employeesNeedingTraining,
    };
  });

  return items.sort((a, b) => b.gap - a.gap);
}

export function computeCertificationGaps(db: DatabaseState) {
  const activeProjects = db.projects.filter(
    (p) => p.status === 'Active' || p.status === 'Planning'
  );
  const skillById = new Map(db.skills.map((s) => [s.id, s]));
  const departments = Array.from(new Set(db.employees.map((e) => e.department)));

  return CERTIFICATION_BENCHMARKS.map((bench) => {
    const holders = db.employees.filter((emp) =>
      emp.certifications.some(
        (c) => c.toLowerCase() === bench.certificationName.toLowerCase()
      )
    );
    const currentHoldersCount = holders.length;
    const gapCount = Math.max(0, bench.targetHoldersCount - currentHoldersCount);

    const affectedProjects = activeProjects
      .filter((proj) => {
        const reqs = db.projectRequirements.filter((r) => r.projectId === proj.id);
        return reqs.some((r) => skillById.get(r.skillId)?.category === bench.category);
      })
      .map((p) => p.name);

    const shortageDepartments = departments.filter((dept) => {
      const deptHolders = holders.filter((h) => h.department === dept);
      return deptHolders.length === 0;
    });

    const priority: 'Critical' | 'Recommended' | 'Nominal' =
      gapCount >= 2 ? 'Critical' : gapCount === 1 ? 'Recommended' : 'Nominal';

    return {
      id: bench.id,
      certificationName: bench.certificationName,
      category: bench.category,
      priority,
      currentHoldersCount,
      targetHoldersCount: bench.targetHoldersCount,
      gapCount,
      currentHolders: holders.map((h) => h.fullName),
      affectedProjects,
      shortageDepartments: shortageDepartments.slice(0, 3),
      recommendedTrainingTrack: bench.recommendedTrainingTrack,
      estimatedWeeks: bench.estimatedWeeks,
    };
  }).sort((a, b) => b.gapCount - a.gapCount);
}

