export interface SiteContent { name: string; roles: string[]; summary: string }
export const site: SiteContent = {
  name: 'Ashish Mishra',
  roles: ['Performance Marketing Trainer', 'Advanced Tracking Practitioner', 'Digital Marketing Consultant'],
  summary: 'Practical digital marketing training, performance marketing and measurement consulting.',
};
export const nav = [['About','/about/'],['Services','/services/'],['Training','/training/'],['Case studies','/case-studies/'],['Blog','/blog/'],['Tools','/tools/'],['Contact','/contact/']] as const;
export const footerNav = [['Experience','/experience/'],['Expertise','/expertise/'],['Resources','/resources/'],['Privacy','/privacy-policy/'],['Terms','/terms/'],['Disclaimer','/disclaimer/']] as const;
