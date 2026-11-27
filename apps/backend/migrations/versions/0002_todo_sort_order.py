from alembic import op
import sqlalchemy as sa

revision = "0002_todo_sort_order"
down_revision = "0002_calendar_event_details"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("todos", sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"))
    op.execute(
        "UPDATE todos t JOIN ("
        "SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS rn FROM todos"
        ") ranked ON ranked.id = t.id SET t.sort_order = ranked.rn"
    )
    op.alter_column("todos", "sort_order", server_default=None)

def downgrade():
    op.drop_column("todos", "sort_order")
