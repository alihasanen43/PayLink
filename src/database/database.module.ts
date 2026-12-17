import { Global, Module, Provider } from '@nestjs/common';
import { DataSource } from 'typeorm';
import dataSource from './data-source';

const dataSourceProvider: Provider = {
  provide: DataSource,
  useFactory: async (): Promise<DataSource> => {
    return dataSource.initialize();
  },
};

const shutdownProvider: Provider = {
  provide: 'DATABASE_SHUTDOWN',
  inject: [DataSource],
  useFactory: (dataSource: DataSource) => ({
    async onApplicationShutdown(): Promise<void> {
      if (dataSource.isInitialized) {
        await dataSource.destroy();
      }
    },
  }),
};

@Global()
@Module({
  providers: [dataSourceProvider, shutdownProvider],
  exports: [DataSource],
})
export class DatabaseModule {}
