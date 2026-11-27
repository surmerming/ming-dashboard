from alembic import op
import sqlalchemy as sa

revision = "0004_todo_start_end"
down_revision = "0003_agent_task_files"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("todos", sa.Column("start_at", sa.DateTime(), nullable=True))
    op.add_column("todos", sa.Column("end_at", sa.DateTime(), nullable=True))
    # 原截止日期回填为当天 00:00 - 23:59:59
    op.execute("UPDATE todos SET start_at = due_at, end_at = DATE_ADD(due_at, INTERVAL 86399 SECOND) WHERE due_at IS NOT NULL")
    op.drop_column("todos", "due_at")

def downgrade():
    op.add_column("todos", sa.Column("due_at", sa.DateTime(), nullable=True))
    op.execute("UPDATE todos SET due_at = start_at WHERE start_at IS NOT NULL")
    op.drop_column("todos", "end_at")
    op.drop_column("todos", "start_at")
