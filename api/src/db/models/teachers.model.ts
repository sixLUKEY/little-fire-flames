import { DataTypes, Model, Sequelize } from 'sequelize';

export class Teacher extends Model {
  declare teacherId: string;
  declare name: string;
  declare description: string;
  declare classId: string | null;
}

export function initTeacherModel(sequelize: Sequelize) {
  Teacher.init(
    {
      teacherId: {
        type: DataTypes.STRING,
        allowNull: false,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      description: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      classId: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    },
    { sequelize, tableName: 'teachers' }
  );
}
