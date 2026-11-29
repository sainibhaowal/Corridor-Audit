export interface NavItem {
  label: string;
  href: string;
  variant?: 'primary' | 'secondary' | 'ghost';
}

export interface Feature {
  id: string;
  number: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  details?: string[];
}

export interface Agent {
  id: number;
  name: string;
  role: string;
  description: string;
  tools: string[];
  color: string;
  icon: React.ReactNode;
}

export interface SettingCategory {
  id: string;
  number: string;
  title: string;
  description: string;
  items: string[];
  icon: React.ReactNode;
}

export interface SecurityFeature {
  title: string;
  description: string;
  icon: React.ReactNode;
}

export interface PipelineStage {
  id: string;
  number: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  details: string[];
}

export interface PlatformIntegration {
  category: string;
  items: Array<{
    name: string;
    description: string;
    logo: React.ReactNode;
  }>;
}

export interface Stat {
  value: string;
  label: string;
  description?: string;
}

export interface Testimonial {
  quote: string;
  author: string;
  role: string;
  company: string;
}