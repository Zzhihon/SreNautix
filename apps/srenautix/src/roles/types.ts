export interface RoleArgs {
  configPath: string;
  serve: 'all' | 'api' | 'console';
}

export interface RoleModule {
  run(args: RoleArgs): Promise<void>;
}
