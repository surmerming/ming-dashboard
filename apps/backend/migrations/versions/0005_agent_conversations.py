from alembic import op
import sqlalchemy as sa

revision = "0005_agent_conversations"
down_revision = "0004_todo_start_end"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "agent_conversations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("model", sa.String(120), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.add_column("agent_tasks", sa.Column("conversation_id", sa.String(36), nullable=True))
    op.create_index("ix_agent_tasks_conversation_id", "agent_tasks", ["conversation_id"])


def downgrade():
    op.drop_index("ix_agent_tasks_conversation_id", table_name="agent_tasks")
    op.drop_column("agent_tasks", "conversation_id")
    op.drop_table("agent_conversations")
