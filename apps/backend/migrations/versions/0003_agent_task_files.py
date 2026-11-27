from alembic import op
import sqlalchemy as sa

revision = "0003_agent_task_files"
down_revision = "0002_todo_sort_order"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("agent_tasks", sa.Column("input_files_json", sa.Text(), nullable=True))
    op.add_column("agent_tasks", sa.Column("output_files_json", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("agent_tasks", "output_files_json")
    op.drop_column("agent_tasks", "input_files_json")
