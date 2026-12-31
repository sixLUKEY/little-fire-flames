import { DataTypes, Model, Sequelize } from 'sequelize';

export class Class extends Model {
  declare classId: string;
  declare name: string;
  declare teacherId: string;
  declare subjectIds: string[];
}

export function initClassModel(sequelize: Sequelize) {
  Class.init(
    {
      classId: {
        type: DataTypes.STRING,
        allowNull: false,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
      },
      teacherId: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      subjectIds: {
        type: DataTypes.JSONB,
        allowNull: true,
        defaultValue: () => [],
      },
    },
    { sequelize, tableName: 'classes' }
  );
}
