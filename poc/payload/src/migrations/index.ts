import * as migration_20261223_025719_initial_sourcezio from './20261223_025719_initial_sourcezio';

export const migrations = [
  {
    up: migration_20261223_025719_initial_sourcezio.up,
    down: migration_20261223_025719_initial_sourcezio.down,
    name: '20261223_025719_initial_sourcezio'
  },
];
